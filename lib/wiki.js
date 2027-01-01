// Carrega as wikis, monta a árvore de categorias e aplica os links automáticos.
// Fontes: os .docx do repositório (content/wiki) e, para páginas mexidas pelo site,
// as linhas do Supabase (estado, versão atual, apelidos) com os arquivos no Storage.
import { dataValor } from './datas';
import { renomeada, partes, listaPastas, pastaPelasCategorias } from './pastas';
import fs from 'node:fs';
import path from 'node:path';
import { unstable_cache } from 'next/cache';
import { parseDocx } from './docx.js';
import { clienteAdmin } from './supabase/server';

const DIR = path.join(process.cwd(), 'content', 'wiki');
const CONF = path.join(process.cwd(), 'content', 'categorias.json');

import { slugify } from './slug.js';
export { slugify };

let confCache = null;
function lerConf() {
  if (!confCache) confCache = JSON.parse(fs.readFileSync(CONF, 'utf8'));
  return confCache;
}

let repoCache = null;
export function arquivosDoRepositorio() {
  if (repoCache) return repoCache;
  repoCache = fs.readdirSync(DIR).filter((f) => f.toLowerCase().endsWith('.docx')).map((f) => {
    const name = f.replace(/\.docx$/i, '').normalize('NFC');
    return { name, slug: slugify(name), file: f };
  });
  return repoCache;
}

// Linhas do banco, guardadas em cache até alguém mexer numa wiki (tag "wiki").
const lerLinhas = unstable_cache(async () => {
  const sb = clienteAdmin();
  if (!sb) return { paginas: [], versoes: [], perfis: {}, conf: null };
  const [p, v, c, a] = await Promise.all([
    sb.from('wiki_paginas').select('*'),
    sb.from('wiki_versoes').select('*').order('numero'),
    sb.from('site_textos').select('texto').eq('chave', 'wiki_categorias').maybeSingle(),
    sb.from('wiki_apagadas').select('slug') // sem o apagar-wiki.sql rodado, vem erro e fica vazio
  ]);
  let confBanco = null;
  try { confBanco = c?.data?.texto ? JSON.parse(c.data.texto) : null; } catch { confBanco = null; }
  if (p.error || v.error) throw new Error((p.error || v.error).message); // erro não fica no cache
  const ids = [...new Set(v.data.map((x) => x.enviado_por).filter(Boolean))];
  const perfis = {};
  if (ids.length) {
    const { data } = await sb.from('perfis').select('id, nome').in('id', ids);
    for (const r of data || []) perfis[r.id] = r.nome;
  }
  return { paginas: p.data, versoes: v.data, perfis, conf: confBanco, apagadas: (a?.data || []).map((x) => x.slug) };
}, ['wiki-linhas-v3'], { tags: ['wiki'], revalidate: 600 });

// Arquivos já lidos, por caminho (cada versão tem um caminho próprio e nunca muda).
const lidos = new Map();
const lerArquivo = (arquivo) => lerDocx(arquivo, 'wiki');
export async function lerDocx(arquivo, bucket = 'wiki') {
  const chave = bucket + '|' + arquivo;
  if (lidos.has(chave)) return lidos.get(chave);
  const job = (async () => {
    let buf;
    if (arquivo.startsWith('repo:')) buf = fs.readFileSync(path.join(DIR, arquivo.slice(5)));
    else {
      const { data, error } = await clienteAdmin().storage.from(bucket).download(arquivo);
      if (error) throw error;
      buf = Buffer.from(await data.arrayBuffer());
    }
    return parseDocx(buf);
  })();
  lidos.set(chave, job);
  job.catch(() => lidos.delete(chave));
  return job;
}

const resumo = (blocks) => {
  const first = blocks.find((b) => b.kind === 'p');
  return first ? (first.text.length > 230 ? first.text.slice(0, 227).trimEnd() + '…' : first.text) : '';
};

// Junta repositório e banco numa lista de entradas { slug, name, estado, atual, versoes, apelidos }.
export function combinar({ paginas, versoes, perfis }, repo, conf) {
  const out = [];
  const montarVersoes = (slug) => versoes.filter((v) => v.slug === slug).map((v) => ({
    numero: v.numero, arquivo: v.arquivo, nomeArquivo: v.nome_arquivo, rascunho: v.rascunho,
    enviadoEm: v.enviado_em, notas: v.notas || null, publicadaEm: v.publicada_em || null, autor: v.enviado_por ? (perfis[v.enviado_por] || 'membro') : 'repositório'
  }));
  const noBanco = new Set();
  for (const p of paginas) {
    const vs = montarVersoes(p.slug);
    const atual = vs.find((v) => v.numero === p.versao_atual) || [...vs].reverse().find((v) => !v.rascunho) || vs[vs.length - 1];
    noBanco.add(p.slug);
    if (!atual) continue;
    out.push({ slug: p.slug, name: p.nome, estado: p.estado, atual, versoes: vs, apelidos: [...new Set([...(conf.apelidos?.[p.nome] || []), ...(p.apelidos || [])])], noBanco: true,
      publicadaEm: p.publicada_em || null, atualizadaEm: p.atualizada_pub_em || null });
  }
  for (const r of repo) {
    if (noBanco.has(r.slug)) continue;
    const v = { numero: 1, arquivo: 'repo:' + r.file, nomeArquivo: r.file, rascunho: false, enviadoEm: null, autor: 'repositório' };
    out.push({ slug: r.slug, name: r.name, estado: 'publicada', atual: v, versoes: [v], apelidos: conf.apelidos?.[r.name] || [], noBanco: false });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

async function entradas() {
  let linhas;
  try { linhas = await lerLinhas(); }
  catch (err) { console.error('wiki: erro ao ler o banco, usando só o repositório', err); linhas = { paginas: [], versoes: [], perfis: {} }; }
  const conf = confDe(linhas);
  // páginas do repositório que o Narrador apagou não voltam
  const apagadas = new Set(linhas.apagadas || []);
  return { lista: combinar(linhas, arquivosDoRepositorio().filter((r) => !apagadas.has(r.slug)), conf), conf };
}

// Categorias: as do arquivo do repositório, trocadas pelas que o Narrador salvou no site (se houver).
const alfa = (a, b) => String(a).localeCompare(String(b), 'pt-BR', { sensitivity: 'base', numeric: true });
export function confDe(linhas) {
  const base = lerConf();
  const b = linhas?.conf;
  const c = b ? { ...base, ...b, apelidos: base.apelidos || {} } : { ...base };
  c.renomes = c.renomes || {};
  // subpastas usadas pelas regras também aparecem na lista (para poder renomear)
  const sub = Object.fromEntries(Object.entries(c.subpastas || {}).map(([k, v]) => [k, [...v]]));
  for (const v of [...Object.values(c.subcategorias || {}), ...Object.values(c.paginas || {}).flatMap(listaPastas)]) {
    const ps = partes(renomeada(v, c));
    if (!c.pastas.includes(ps[0])) continue;
    for (let i = 1; i < ps.length; i++) { const pai = ps.slice(0, i).join('/'); if (!(sub[pai] ||= []).includes(ps[i])) sub[pai].push(ps[i]); }
  }
  for (const k of Object.keys(sub)) sub[k].sort(alfa);
  c.subpastas = sub;
  c.pastas = [...c.pastas].sort(alfa); // sempre em ordem alfabética
  return c;
}
export async function categoriasAtuais() {
  let linhas; try { linhas = await lerLinhas(); } catch { linhas = null; }
  return confDe(linhas);
}

// Wiki montada por público: "publico" vê só páginas publicadas; "equipe" vê tudo.
const montadas = new Map();

export async function loadWiki(publico = 'publico') {
  const { lista: todas, conf } = await entradas();
  const lista = todas.filter((e) => publico === 'equipe' || e.estado === 'publicada');
  const chave = publico + '|' + JSON.stringify(conf) + '|' + lista.map((e) => `${e.slug}:${e.estado}:${e.atual.arquivo}:${e.apelidos.join(',')}:${e.versoes.length}:${e.publicadaEm}:${e.atualizadaEm}:${(e.atual.notas || '').length}`).join('|');
  const pronto = montadas.get(publico);
  if (pronto && pronto.chave === chave) return pronto.wiki;
  const job = montar(lista, conf);
  montadas.set(publico, { chave, wiki: job });
  job.catch(() => montadas.delete(publico));
  return job;
}

async function montar(lista, conf) {
  const pages = await Promise.all(lista.map(async (e) => {
    let data;
    try { data = await lerArquivo(e.atual.arquivo); }
    catch (err) {
      console.error('wiki: não consegui ler', e.atual.arquivo, err);
      data = { title: e.name.toUpperCase(), categories: [], blocks: [{ kind: 'p', text: 'Não foi possível ler o arquivo desta versão.', runs: [{ t: 'Não foi possível ler o arquivo desta versão.' }] }] };
    }
    return {
      name: e.name, slug: e.slug, file: e.atual.nomeArquivo, arquivo: e.atual.arquivo, temFoto: !!data.foto, estado: e.estado, versao: e.atual.numero,
      enviadoEm: e.atual.enviadoEm, versoes: e.versoes, noBanco: e.noBanco,
      // páginas que vieram do repositório: a postagem original é a data escrita no .docx da primeira versão
      publicadaEm: (e.versoes[0]?.arquivo?.startsWith('repo:') && data.postada && dataValor(data.postada)) ? new Date(dataValor(data.postada) + 3 * 3600 * 1000).toISOString() : e.publicadaEm || null,
      atualizadaEm: e.atualizadaEm || null,
      notas: e.atualizadaEm ? e.atual.notas || null : null,
      title: data.title || e.name.toUpperCase(), postada: data.postada, atualizada: data.atualizada,
      categories: data.categories, blocks: data.blocks, summary: resumo(data.blocks), aliases: e.apelidos,
      ficha: data.ficha || null, abasDoc: data.abas || null
    };
  }));
  juntarAbas(pages);
  const linker = buildLinker(pages);
  const citedBy = {};
  for (const p of pages) {
    p.linked = linkBlocks(p.blocks, linker, p.slug);
    // os nomes dentro da infobox também viram link
    if (p.ficha) p.ficha = { ...p.ficha, grupos: p.ficha.grupos.map((g) => ({ ...g, linhas: g.linhas.map((l) => ({ ...l, runs: linkRuns(l.runs, linker, p.slug) })) })) };
    const targets = new Set();
    for (const b of p.linked) for (const r of b.runs || []) if (r.link) targets.add(r.link);
    for (const t of targets) (citedBy[t] = citedBy[t] || []).push({ name: p.name, slug: p.slug });
  }
  return { pages, conf, bySlug: Object.fromEntries(pages.map((p) => [p.slug, p])), linker, citedBy };
}

// ---------- abas (jeito A: um .docx por aba) ----------
// "Rentaro - Poder" é a aba PODER da página "Rentaro". A página principal é a aba GERAL (ou o nome que a barra der).
const normNome = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export function juntarAbas(pages) {
  const porNome = new Map(pages.map((p) => [normNome(p.name), p]));
  for (const p of pages) { p.abaDe = null; p.abaNome = null; p.abas = null; }
  for (const p of pages) {
    const m = p.name.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    const pai = m && porNome.get(normNome(m[1]));
    if (pai && pai !== p) { p.abaDe = pai.slug; p.abaNome = m[2].trim().toUpperCase(); }
  }
  for (const pai of pages) {
    const filhas = pages.filter((p) => p.abaDe === pai.slug);
    if (!filhas.length) continue;
    // a ordem vem da barra de abas do .docx principal; as que não estiverem nela vão para o fim, em ordem alfabética
    const ordem = (pai.abasDoc?.nomes || []).map(normNome);
    const pos = (n) => { const i = ordem.indexOf(normNome(n)); return i < 0 ? 999 : i; };
    const geral = pai.abasDoc?.nomes?.[0] || 'GERAL';
    filhas.sort((a, b) => pos(a.abaNome) - pos(b.abaNome) || a.abaNome.localeCompare(b.abaNome, 'pt-BR'));
    pai.abas = [{ nome: geral.toUpperCase(), slug: pai.slug, estado: pai.estado }, ...filhas.map((f) => ({ nome: f.abaNome, slug: f.slug, estado: f.estado }))];
  }
}

// Uma versão específica (para a equipe conferir rascunhos e versões antigas).
export async function lerVersao(wiki, page, numero) {
  const v = page.versoes.find((x) => x.numero === numero);
  if (!v) return null;
  const data = await lerArquivo(v.arquivo);
  return { versao: v, data, linked: linkBlocks(data.blocks, wiki.linker, page.slug) };
}

// Confere se um .docx enviado pode ser lido, antes de registrar a versão.
export async function conferirDocx(buf) {
  const data = await parseDocx(buf);
  if (!data.blocks.length) throw new Error('O arquivo está vazio.');
  return data;
}

// ---------- links automáticos ----------
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function variants(term) {
  const v = [term, term + 's'];
  if (/[rzl]$/i.test(term)) v.push(term + 'es');
  return v;
}

function buildLinker(pages) {
  const map = new Map();
  const ocultas = new Set(pages.filter((p) => p.estado !== 'publicada').map((p) => p.slug));
  for (const p of pages) for (const t of [p.name, ...p.aliases]) for (const v of variants(t)) if (!map.has(v)) map.set(v, p.slug);
  const terms = [...map.keys()].sort((a, b) => b.length - a.length);
  const re = terms.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${terms.map(esc).join('|')})(?![\\p{L}\\p{N}])`, 'gu') : null;
  return { re, map, ocultas };
}

export function linkRuns(runs, linker, selfSlug) {
  if (!linker.re) return runs;
  const out = [];
  for (const r of runs) {
    let last = 0; const s = r.t;
    linker.re.lastIndex = 0;
    let m;
    while ((m = linker.re.exec(s))) {
      const slug = linker.map.get(m[1]);
      if (!slug || slug === selfSlug) continue;
      if (m.index > last) out.push({ ...r, t: s.slice(last, m.index) });
      out.push({ ...r, t: m[1], link: slug, ...(linker.ocultas.has(slug) ? { oculta: true } : {}) });
      last = m.index + m[1].length;
    }
    if (last < s.length) out.push({ ...r, t: s.slice(last) });
  }
  return out;
}

export function linkBlocks(blocks, linker, selfSlug) {
  return blocks.map((b) => {
    if (b.kind === 'p' || b.kind === 'li') return { ...b, runs: linkRuns(b.runs, linker, selfSlug) };
    if (b.kind === 'table') return { ...b, rows: b.rows.map((row) => row.map((cell) => cell.map((runs) => linkRuns(runs, linker, selfSlug)))) };
    return b;
  });
}

// ---------- árvore ----------
// Aplica as pastas renomeadas pelo Narrador ("Itens" → "Objetos", "Terminologia/Witsis" → …)
export { renomeada };
// Todas as pastas da página: as escolhidas à mão (uma ou várias) ou, sem escolha, a do .docx.
export function pageFolders(page, conf) {
  const forced = listaPastas((conf.paginas || {})[page.name]);
  return forced.length ? forced : [pastaDoDocx(page, conf)];
}
// A primeira pasta (para rótulos curtos).
export function pageFolder(page, conf) { return pageFolders(page, conf)[0]; }
// Rótulo com todas as pastas: "Terminologia › Caminho · Witsis".
export const rotuloPastas = (page, conf) => pageFolders(page, conf).map((f) => f.split('/').join(' › ')).join(' · ');

export function pastaDoDocx(page, conf) { return pastaPelasCategorias(page.categories, conf); }

export function buildTree(pages, conf) {
  const montarNo = (cam, nome) => ({ name: nome, children: (conf.subpastas?.[cam] || []).map((s) => montarNo(cam + '/' + s, s)), pages: [] });
  const tree = conf.pastas.map((p) => montarNo(p, p));
  // acha (ou cria) a pasta em qualquer nível
  const get = (folderPath) => {
    let nivel = tree, node = null;
    for (const seg of partes(folderPath)) {
      node = nivel.find((n) => n.name === seg);
      if (!node) { node = { name: seg, children: [], pages: [] }; nivel.push(node); }
      nivel = node.children;
    }
    return node || get('Terminologia');
  };
  for (const p of pages) for (const f of (p.abaDe ? [] : pageFolders(p, conf))) {
    const no = get(f);
    if (!no.pages.some((x) => x.slug === p.slug)) no.pages.push({ name: p.name, slug: p.slug, estado: p.estado });
  }
  // tudo em ordem alfabética: categorias, subcategorias e páginas
  const ordenar = (nos) => { nos.sort((a, b) => alfa(a.name, b.name)); for (const n of nos) { n.pages.sort((a, b) => alfa(a.name, b.name)); ordenar(n.children); } return nos; };
  return ordenar(tree);
}

// Foto da Infobox de uma página (para a ficha dos protagonistas).
export async function fotoDaPagina(page) {
  if (!page?.temFoto) return null;
  const d = await lerDocx(page.arquivo, 'wiki');
  return d.foto || null;
}
