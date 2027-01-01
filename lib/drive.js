import 'server-only';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { revalidateTag } from 'next/cache';
import { clienteAdmin } from './supabase/server';
import { arquivosDoRepositorio, conferirDocx, slugify } from './wiki';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const GDOC = 'application/vnd.google-apps.document';
const PASTA_MIME = 'application/vnd.google-apps.folder';
const POR_VEZ = 12; // arquivos importados por rodada (o resto vai na próxima)

export function configDrive() {
  let chave = null;
  try { chave = process.env.GOOGLE_DRIVE_KEY ? JSON.parse(process.env.GOOGLE_DRIVE_KEY) : null; } catch { chave = 'invalida'; }
  const bruto = process.env.DRIVE_PASTA || '';
  const pasta = (/folders\/([\w-]+)/.exec(bruto) || /[?&]id=([\w-]+)/.exec(bruto) || [null, bruto.trim()])[1] || null;
  return { chave, pasta, email: chave && chave !== 'invalida' ? chave.client_email : null };
}

const b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
let tokenCache = null;
async function token(chave) {
  if (tokenCache && tokenCache.ate > Date.now() + 60000) return tokenCache.t;
  const agora = Math.floor(Date.now() / 1000);
  const corpo = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: chave.client_email, scope: 'https://www.googleapis.com/auth/drive.readonly', aud: 'https://oauth2.googleapis.com/token', iat: agora, exp: agora + 3600 })}`;
  const assinatura = crypto.createSign('RSA-SHA256').update(corpo).sign(chave.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${corpo}.${assinatura}` })
  });
  const j = await r.json();
  if (!r.ok) throw new Error('Google recusou a chave: ' + (j.error_description || j.error || r.status));
  tokenCache = { t: j.access_token, ate: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

async function api(t, url) {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${t}` } });
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error?.message || `Drive respondeu ${r.status}`); }
  return r;
}

// Todos os .docx e Google Docs da pasta (e subpastas).
async function listar(t, pasta, profundidade = 0) {
  const out = [];
  let pagina = '';
  do {
    const q = encodeURIComponent(`'${pasta}' in parents and trashed = false`);
    const r = await (await api(t, `https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=nextPageToken,files(id,name,mimeType,md5Checksum,modifiedTime)${pagina ? '&pageToken=' + pagina : ''}`)).json();
    for (const f of r.files || []) {
      if (f.mimeType === PASTA_MIME && profundidade < 4) out.push(...(await listar(t, f.id, profundidade + 1)));
      else if (f.mimeType === GDOC || (f.mimeType === DOCX && /\.docx$/i.test(f.name))) out.push(f);
    }
    pagina = r.nextPageToken || '';
  } while (pagina);
  return out;
}

async function baixar(t, f) {
  const url = f.mimeType === GDOC
    ? `https://www.googleapis.com/drive/v3/files/${f.id}/export?mimeType=${encodeURIComponent(DOCX)}`
    : `https://www.googleapis.com/drive/v3/files/${f.id}?alt=media&supportsAllDrives=true`;
  return Buffer.from(await (await api(t, url)).arrayBuffer());
}

const md5 = (buf) => crypto.createHash('md5').update(buf).digest('hex');

// md5 da versão atual da página no site (para não importar o que já é igual)
async function md5Atual(sb, pagina) {
  const v = pagina.versoes.find((x) => x.numero === pagina.versao_atual) || pagina.versoes[pagina.versoes.length - 1];
  if (!v) return null;
  try {
    if (v.arquivo.startsWith('repo:')) return md5(fs.readFileSync(path.join(process.cwd(), 'content', 'wiki', v.arquivo.slice(5))));
    const { data } = await sb.storage.from('wiki').download(v.arquivo);
    return data ? md5(Buffer.from(await data.arrayBuffer())) : null;
  } catch { return null; }
}

export async function sincronizarDrive() {
  const { chave, pasta } = configDrive();
  if (!chave || !pasta) return { configurado: false };
  if (chave === 'invalida') throw new Error('A variável GOOGLE_DRIVE_KEY não é um JSON válido.');
  const sb = clienteAdmin();
  if (!sb) throw new Error('Falta a chave secreta do Supabase no Vercel.');
  const t = await token(chave);
  const arquivos = await listar(t, pasta);
  const [{ data: conhecidos }, { data: paginas }, { data: versoes }, { data: apagadasL }] = await Promise.all([
    sb.from('drive_arquivos').select('*'), sb.from('wiki_paginas').select('slug, nome, versao_atual'), sb.from('wiki_versoes').select('slug, numero, arquivo').order('numero'),
    sb.from('wiki_apagadas').select('slug')
  ]);
  const apagadas = new Set((apagadasL || []).map((x) => x.slug));
  const porId = Object.fromEntries((conhecidos || []).map((k) => [k.arquivo_id, k]));
  const repo = Object.fromEntries(arquivosDoRepositorio().map((r) => [r.slug, r]));
  const banco = Object.fromEntries((paginas || []).map((p) => [p.slug, { ...p, versoes: (versoes || []).filter((v) => v.slug === p.slug) }]));
  const res = { configurado: true, total: arquivos.length, importados: [], novos: [], erros: [], pendentes: 0 };
  let feitos = 0;
  for (const f of arquivos) {
    const k = porId[f.id];
    const mudou = !k || k.situacao === 'erro' || (f.md5Checksum ? f.md5Checksum !== k.md5 : new Date(f.modifiedTime).getTime() !== new Date(k.modificado_em || 0).getTime());
    if (!mudou) continue;
    if (feitos >= POR_VEZ) { res.pendentes++; continue; }
    feitos++;
    const nome = f.name.replace(/\.docx$/i, '').normalize('NFC').trim();
    const slug = slugify(nome);
    const registro = { arquivo_id: f.id, nome: f.name, slug, md5: f.md5Checksum || null, modificado_em: f.modifiedTime, sincronizado_em: new Date().toISOString() };
    try {
      if (!slug) throw new Error('Nome de arquivo inválido.');
      const buf = await baixar(t, f);
      const soma = md5(buf);
      let pagina = banco[slug];
      if (!pagina && repo[slug] && !apagadas.has(slug)) pagina = { slug, nome: repo[slug].name, versao_atual: 1, versoes: [{ numero: 1, arquivo: 'repo:' + repo[slug].file }], doRepo: true };
      if (pagina && (await md5Atual(sb, pagina)) === soma) { await sb.from('drive_arquivos').upsert({ ...registro, situacao: 'ok', erro: null, versao: pagina.versao_atual }); continue; }
      await conferirDocx(buf);
      const caminho = `${slug}/${Date.now()}-drive.docx`;
      const { error: eUp } = await sb.storage.from('wiki').upload(caminho, buf, { contentType: DOCX });
      if (eUp) throw new Error(eUp.message);
      const nomeArquivo = /\.docx$/i.test(f.name) ? f.name.normalize('NFC') : `${nome}.docx`;
      if (!pagina) {
        const { error } = await sb.from('wiki_paginas').insert({ slug, nome, estado: 'rascunho', versao_atual: 1 });
        if (error) throw new Error(error.message);
        const { error: e2 } = await sb.from('wiki_versoes').insert({ slug, numero: 1, arquivo: caminho, nome_arquivo: nomeArquivo, rascunho: false, enviado_por: null });
        if (e2) throw new Error(e2.message);
        await sb.from('drive_arquivos').upsert({ ...registro, situacao: 'novo', erro: null, versao: 1 });
        if (apagadas.has(slug)) await sb.from('wiki_apagadas').delete().eq('slug', slug);
        res.novos.push(nome);
      } else {
        if (pagina.doRepo) {
          await sb.from('wiki_paginas').insert({ slug, nome: pagina.nome, estado: 'publicada', versao_atual: 1 });
          await sb.from('wiki_versoes').insert({ slug, numero: 1, arquivo: 'repo:' + repo[slug].file, nome_arquivo: repo[slug].file, enviado_por: null });
        }
        const numero = Math.max(0, ...pagina.versoes.map((v) => v.numero)) + 1;
        const { error } = await sb.from('wiki_versoes').insert({ slug, numero, arquivo: caminho, nome_arquivo: nomeArquivo, rascunho: false, enviado_por: null });
        if (error) throw new Error(error.message);
        const { error: e3 } = await sb.from('wiki_paginas').update({ versao_atual: numero }).eq('slug', slug);
        if (e3) throw new Error(e3.message);
        await sb.from('drive_arquivos').upsert({ ...registro, situacao: 'importado', erro: null, versao: numero });
        res.importados.push(pagina.nome);
      }
    } catch (e) {
      await sb.from('drive_arquivos').upsert({ ...registro, md5: null, situacao: 'erro', erro: String(e.message).slice(0, 300) });
      res.erros.push(`${f.name}: ${e.message}`);
    }
  }
  if (res.importados.length || res.novos.length) revalidateTag('wiki', { expire: 0 });
  return res;
}
