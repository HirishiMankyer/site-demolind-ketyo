import 'server-only';
import JSZip from 'jszip';
import { clienteAdmin } from './supabase/server';

// Tabelas copiadas (as chaves internas e as inscrições de celular ficam de fora).
const TABELAS = ['perfis', 'presenca', 'protagonistas', 'wiki_paginas', 'wiki_versoes', 'nomes_alterados', 'leituras', 'visitas',
  'notificacoes', 'agenda', 'capitulos', 'capitulo_versoes', 'mensagens', 'edicoes', 'objecoes', 'vistos'];
const PASTAS = ['wiki', 'fotos', 'capitulos', 'chat', 'extras'];
const MANTER = 10;

async function tudo(sb, tabela) {
  const linhas = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await sb.from(tabela).select('*').range(de, de + 999);
    if (error) throw new Error(`${tabela}: ${error.message}`);
    linhas.push(...data);
    if (data.length < 1000) return linhas;
  }
}

async function listar(sb, pasta, prefixo = '') {
  const out = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await sb.storage.from(pasta).list(prefixo, { limit: 1000, offset: de });
    if (error) throw new Error(`${pasta}: ${error.message}`);
    for (const f of data) {
      const caminho = prefixo ? `${prefixo}/${f.name}` : f.name;
      if (f.id === null) out.push(...(await listar(sb, pasta, caminho))); else out.push(caminho);
    }
    if (data.length < 1000) return out;
  }
}

export async function fazerBackup() {
  const sb = clienteAdmin();
  if (!sb) throw new Error('Falta a chave secreta do Supabase no Vercel.');
  const zip = new JSZip();
  const inicio = Date.now();
  const resumo = { feito_em: new Date().toISOString(), tabelas: {}, arquivos: {} };
  // todas as tabelas do banco (com o seguranca.sql); sem ele, a lista fixa
  const { data: todas } = await sb.rpc('tabelas_do_backup');
  for (const t of todas?.length ? todas : TABELAS) {
    try { const l = await tudo(sb, t); zip.file(`tabelas/${t}.json`, JSON.stringify(l)); resumo.tabelas[t] = l.length; }
    catch (e) { resumo.tabelas[t] = 'erro: ' + e.message; }
  }
  const contas = [];
  for (let page = 1; ; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) break;
    contas.push(...data.users.map((u) => ({ id: u.id, email: u.email, criado_em: u.created_at, nome: u.user_metadata?.nome })));
    if (data.users.length < 1000) break;
  }
  zip.file('tabelas/contas_login.json', JSON.stringify(contas)); resumo.tabelas.contas_login = contas.length;
  for (const p of PASTAS) {
    let n = 0;
    try {
      const arquivos = await listar(sb, p);
      for (let i = 0; i < arquivos.length; i += 8) {
        if (Date.now() - inicio > 45000) { resumo.incompleta = (resumo.incompleta || []).concat(p); break; } // não passa do tempo do Vercel
        await Promise.all(arquivos.slice(i, i + 8).map(async (a) => {
          const { data } = await sb.storage.from(p).download(a);
          if (data) { zip.file(`arquivos/${p}/${a}`, Buffer.from(await data.arrayBuffer())); n++; }
        }));
      }
      resumo.arquivos[p] = n;
    } catch (e) { resumo.arquivos[p] = 'erro: ' + e.message; }
  }
  zip.file('LEIA.json', JSON.stringify(resumo, null, 2));
  zip.file('COMO-RESTAURAR.txt', RESTAURAR);
  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  // confere a cópia antes de guardar: abre de novo e vê se tudo está lá e lê sem erro
  const conferencia = await conferirZip(buf);
  if (!conferencia.ok) throw new Error('A cópia saiu com defeito: ' + conferencia.problemas.slice(0, 3).join('; '));
  const agora = new Date().toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).replace(' ', '_').replace(/:/g, '-').slice(0, 16);
  const nome = `copia-${agora}.zip`;
  const { error } = await sb.storage.from('backups').upload(nome, buf, { contentType: 'application/zip', upsert: true });
  if (error) throw new Error('Não consegui guardar a cópia: ' + error.message);
  // apaga as mais antigas
  const lista = await listarBackups();
  const velhas = lista.slice(MANTER).map((b) => b.nome);
  if (velhas.length) await sb.storage.from('backups').remove(velhas);
  return { nome, tamanho: buf.length, ...resumo, conferida: true };
}

export async function listarBackups() {
  const sb = clienteAdmin();
  if (!sb) return [];
  const { data, error } = await sb.storage.from('backups').list('', { limit: 100, sortBy: { column: 'name', order: 'desc' } });
  if (error) return [];
  return data.filter((f) => f.name.endsWith('.zip')).map((f) => ({ nome: f.name, tamanho: f.metadata?.size || 0, em: f.created_at }));
}

export async function linkBackup(nome) {
  const sb = clienteAdmin();
  if (!/^copia-[\w-]+\.zip$/.test(nome)) throw new Error('Arquivo inválido.');
  const { data, error } = await sb.storage.from('backups').createSignedUrl(nome, 300, { download: nome });
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

const RESTAURAR = `Como restaurar esta cópia
=========================
tabelas/*.json  → uma lista de linhas por tabela do banco (formato JSON).
arquivos/<pasta>/... → os arquivos de cada pasta do Supabase Storage (wiki, fotos, capitulos, chat, extras).
tabelas/contas_login.json → e-mails e nomes das contas (as senhas NÃO ficam na cópia; cada um usa "Esqueci a senha").

Para voltar UMA coisa (ex.: uma wiki ou um capítulo apagado de vez): mande o arquivo da tabela para o Claude e diga o que quer recuperar.
Para voltar TUDO num projeto novo do Supabase: rode os arquivos .sql da pasta supabase/ do repositório, na ordem de criação,
e depois importe as tabelas (Table Editor › Import data from CSV/JSON) e envie as pastas de arquivos para o Storage.
`;

// Abre um .zip de cópia e confere: todas as tabelas leem como JSON e os números batem com o LEIA.json
export async function conferirZip(buf) {
  const problemas = [];
  let zip;
  try { zip = await JSZip.loadAsync(buf); } catch (e) { return { ok: false, problemas: ['o .zip não abre: ' + e.message] }; }
  let resumo = null;
  try { resumo = JSON.parse(await zip.file('LEIA.json').async('string')); } catch { problemas.push('sem o LEIA.json'); }
  const tabelas = {}, arquivos = {};
  for (const f of Object.values(zip.files)) {
    if (f.dir) continue;
    const m = /^tabelas\/(.+)\.json$/.exec(f.name);
    if (m) {
      try { const l = JSON.parse(await f.async('string')); if (!Array.isArray(l)) throw new Error('não é lista'); tabelas[m[1]] = l.length; }
      catch (e) { problemas.push(`${m[1]}: ${e.message}`); }
      continue;
    }
    const a = /^arquivos\/([^/]+)\//.exec(f.name);
    if (a) arquivos[a[1]] = (arquivos[a[1]] || 0) + 1;
  }
  if (resumo) {
    for (const [t, n] of Object.entries(resumo.tabelas || {})) if (typeof n === 'number' && tabelas[t] !== n) problemas.push(`${t}: esperava ${n} linhas, achei ${tabelas[t] ?? 0}`);
    for (const [p, n] of Object.entries(resumo.arquivos || {})) if (typeof n === 'number' && (arquivos[p] || 0) !== n) problemas.push(`${p}: esperava ${n} arquivos, achei ${arquivos[p] || 0}`);
    for (const [t, n] of Object.entries(resumo.tabelas || {})) if (typeof n === 'string') problemas.push(`${t}: ${n}`);
  }
  return { ok: problemas.length === 0, problemas, tabelas: Object.keys(tabelas).length, linhas: Object.values(tabelas).reduce((a, b) => a + b, 0), arquivos: Object.values(arquivos).reduce((a, b) => a + b, 0), feito_em: resumo?.feito_em };
}

export async function conferirBackup(nome) {
  const sb = clienteAdmin();
  if (!/^copia-[\w-]+\.zip$/.test(nome)) throw new Error('Arquivo inválido.');
  const { data, error } = await sb.storage.from('backups').download(nome);
  if (error) throw new Error(error.message);
  return conferirZip(Buffer.from(await data.arrayBuffer()));
}
