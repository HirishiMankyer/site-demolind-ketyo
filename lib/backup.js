import 'server-only';
import JSZip from 'jszip';
import { clienteAdmin } from './supabase/server';

// Tabelas copiadas (as chaves internas e as inscrições de celular ficam de fora).
const TABELAS = ['perfis', 'presenca', 'protagonistas', 'wiki_paginas', 'wiki_versoes', 'nomes_alterados', 'leituras', 'visitas',
  'notificacoes', 'agenda', 'capitulos', 'capitulo_versoes', 'mensagens', 'edicoes', 'objecoes', 'vistos'];
const PASTAS = ['wiki', 'fotos', 'capitulos'];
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
  const resumo = { feito_em: new Date().toISOString(), tabelas: {}, arquivos: {} };
  for (const t of TABELAS) {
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
  zip.file('tabelas/contas.json', JSON.stringify(contas)); resumo.tabelas.contas = contas.length;
  for (const p of PASTAS) {
    let n = 0;
    try {
      const arquivos = await listar(sb, p);
      for (let i = 0; i < arquivos.length; i += 8) {
        await Promise.all(arquivos.slice(i, i + 8).map(async (a) => {
          const { data } = await sb.storage.from(p).download(a);
          if (data) { zip.file(`arquivos/${p}/${a}`, Buffer.from(await data.arrayBuffer())); n++; }
        }));
      }
      resumo.arquivos[p] = n;
    } catch (e) { resumo.arquivos[p] = 'erro: ' + e.message; }
  }
  zip.file('LEIA.json', JSON.stringify(resumo, null, 2));
  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  const agora = new Date().toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).replace(' ', '_').replace(/:/g, '-').slice(0, 16);
  const nome = `copia-${agora}.zip`;
  const { error } = await sb.storage.from('backups').upload(nome, buf, { contentType: 'application/zip', upsert: true });
  if (error) throw new Error('Não consegui guardar a cópia: ' + error.message);
  // apaga as mais antigas
  const lista = await listarBackups();
  const velhas = lista.slice(MANTER).map((b) => b.nome);
  if (velhas.length) await sb.storage.from('backups').remove(velhas);
  return { nome, tamanho: buf.length, ...resumo };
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
