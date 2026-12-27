// Carrega as wikis (.docx em content/wiki), monta a árvore de categorias e aplica os links automáticos.
import fs from 'node:fs';
import path from 'node:path';
import { parseDocx } from './docx.js';

const DIR = path.join(process.cwd(), 'content', 'wiki');
const CONF = path.join(process.cwd(), 'content', 'categorias.json');

export function slugify(name) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

let cache = null;

export async function loadWiki() {
  if (cache) return cache;
  const conf = JSON.parse(fs.readFileSync(CONF, 'utf8'));
  const files = fs.readdirSync(DIR).filter((f) => f.toLowerCase().endsWith('.docx')).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const pages = [];
  for (const f of files) {
    const name = f.replace(/\.docx$/i, '').normalize('NFC');
    const stat = fs.statSync(path.join(DIR, f));
    const data = await parseDocx(fs.readFileSync(path.join(DIR, f)));
    const first = data.blocks.find((b) => b.kind === 'p');
    pages.push({
      name, slug: slugify(name), file: f, size: stat.size,
      title: data.title || name.toUpperCase(), postada: data.postada, atualizada: data.atualizada,
      categories: data.categories, blocks: data.blocks,
      summary: first ? (first.text.length > 230 ? first.text.slice(0, 227).trimEnd() + '…' : first.text) : '',
      aliases: (conf.apelidos || {})[name] || []
    });
  }
  const linker = buildLinker(pages);
  const citedBy = {};
  for (const p of pages) {
    p.linked = linkBlocks(p.blocks, linker, p.slug);
    const targets = new Set();
    for (const b of p.linked) for (const r of b.runs || []) if (r.link) targets.add(r.link);
    for (const t of targets) (citedBy[t] = citedBy[t] || []).push({ name: p.name, slug: p.slug });
  }
  cache = { pages, conf, bySlug: Object.fromEntries(pages.map((p) => [p.slug, p])), linker, citedBy };
  return cache;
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
  for (const p of pages) for (const t of [p.name, ...p.aliases]) for (const v of variants(t)) if (!map.has(v)) map.set(v, p.slug);
  const terms = [...map.keys()].sort((a, b) => b.length - a.length);
  const re = terms.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${terms.map(esc).join('|')})(?![\\p{L}\\p{N}])`, 'gu') : null;
  return { re, map };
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
      out.push({ ...r, t: m[1], link: slug });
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
export function pageFolder(page, conf) {
  const forced = (conf.paginas || {})[page.name];
  if (forced) return forced;
  for (const c of page.categories) if (conf.subcategorias && conf.subcategorias[c]) return conf.subcategorias[c];
  return page.categories[0] || 'Terminologia';
}

export function buildTree(pages, conf) {
  const tree = conf.pastas.map((p) => ({ name: p, children: [], pages: [] }));
  const get = (folderPath) => {
    const [top, sub] = folderPath.split('/');
    let node = tree.find((n) => n.name === top);
    if (!node) { node = { name: top, children: [], pages: [] }; tree.push(node); }
    if (!sub) return node;
    let child = node.children.find((c) => c.name === sub);
    if (!child) { child = { name: sub, children: [], pages: [] }; node.children.push(child); }
    return child;
  };
  for (const p of pages) get(pageFolder(p, conf)).pages.push({ name: p.name, slug: p.slug });
  return tree;
}
