// Lê um .docx de wiki e devolve título, datas, categorias e blocos (títulos coloridos, parágrafos, listas, tabelas).
import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';

const parser = new XMLParser({ preserveOrder: true, ignoreAttributes: false, attributeNamePrefix: '', trimValues: false });

const tagOf = (n) => Object.keys(n).find((k) => k !== ':@');
const kids = (n) => (n ? n[tagOf(n)] || [] : []);
const attrs = (n) => (n && n[':@']) || {};
const find = (arr, tag) => (arr || []).find((n) => tagOf(n) === tag);
const findAll = (arr, tag) => (arr || []).filter((n) => tagOf(n) === tag);
const val = (n, a = 'w:val') => (n ? attrs(n)[a] : undefined);

function parseStyles(xml) {
  const map = {};
  if (!xml) return map;
  const root = parser.parse(xml);
  const styles = kids(find(root, 'w:styles'));
  for (const s of findAll(styles, 'w:style')) {
    const id = attrs(s)['w:styleId'];
    const name = (val(find(kids(s), 'w:name')) || '').toLowerCase();
    const based = val(find(kids(s), 'w:basedOn'));
    const pPr = kids(find(kids(s), 'w:pPr'));
    const shd = find(pPr, 'w:shd');
    map[id] = { name, based, fill: shd ? attrs(shd)['w:fill'] : undefined };
  }
  return map;
}

function styleKind(styles, id) {
  let cur = id, guard = 0;
  while (cur && styles[cur] && guard++ < 10) {
    const n = styles[cur].name;
    if (n === 'title' || n === 'título') return 'title';
    let m = n.match(/^(?:heading|título)\s*([1-6])$/);
    if (m) return 'h' + m[1];
    cur = styles[cur].based;
  }
  if (/^(Heading|Ttulo|Titulo)([1-6])$/i.test(id || '')) return 'h' + id.replace(/\D/g, '');
  if (/^(Title|Ttulo|Titulo)$/i.test(id || '')) return 'title';
  return 'p';
}

function parseNumbering(xml) {
  const num = {};
  if (!xml) return num;
  const root = kids(find(parser.parse(xml), 'w:numbering'));
  const abs = {};
  for (const a of findAll(root, 'w:abstractNum')) {
    const id = attrs(a)['w:abstractNumId'];
    abs[id] = {};
    for (const l of findAll(kids(a), 'w:lvl')) abs[id][attrs(l)['w:ilvl']] = val(find(kids(l), 'w:numFmt'));
  }
  for (const n of findAll(root, 'w:num')) num[attrs(n)['w:numId']] = abs[val(find(kids(n), 'w:abstractNumId'))] || {};
  return num;
}

// junta runs de um parágrafo (entra em links, inserções, campos etc.)
function collectRuns(nodes, out) {
  for (const n of nodes || []) {
    const t = tagOf(n);
    if (t === 'w:r') {
      const rk = kids(n);
      const rPr = kids(find(rk, 'w:rPr'));
      const on = (tag) => { const x = find(rPr, tag); return !!x && val(x) !== '0' && val(x) !== 'false'; };
      const b = on('w:b'), i = on('w:i');
      for (const c of rk) {
        const ct = tagOf(c);
        if (ct === 'w:t') out.push({ t: kids(c).map((x) => x['#text'] ?? '').join(''), b, i });
        else if (ct === 'w:tab') out.push({ t: '\t', b, i });
        else if (ct === 'w:br' || ct === 'w:cr') out.push({ t: '\n', b, i });
      }
    } else if (t === 'w:del' || t === 'w:pPr' || t === 'w:moveFrom') {
      continue;
    } else if (t && t.startsWith('w:')) {
      collectRuns(kids(n), out);
    }
  }
  return out;
}

function mergeRuns(runs) {
  const out = [];
  for (const r of runs) {
    if (!r.t) continue;
    const last = out[out.length - 1];
    if (last && last.b === r.b && last.i === r.i) last.t += r.t; else out.push({ ...r });
  }
  return out;
}

function paragraph(p, ctx) {
  const pk = kids(p);
  const pPr = kids(find(pk, 'w:pPr'));
  const styleId = val(find(pPr, 'w:pStyle'));
  const kind = styleKind(ctx.styles, styleId);
  const shd = find(pPr, 'w:shd');
  const fill = (shd && attrs(shd)['w:fill']) || ctx.styles[styleId]?.fill;
  const jc = val(find(pPr, 'w:jc'));
  const bdr = kids(find(pPr, 'w:pBdr'));
  const left = find(bdr, 'w:left'), top = find(bdr, 'w:top');
  const numPr = kids(find(pPr, 'w:numPr'));
  const runs = mergeRuns(collectRuns(pk, []));
  const text = runs.map((r) => r.t).join('');
  const blk = { kind, runs, text };
  if (fill && fill !== 'auto') blk.fill = fill;
  if (jc) blk.align = jc;
  const bc = (left && attrs(left)['w:color']) || (top && attrs(top)['w:color']);
  if (bc && bc !== 'auto') blk.border = bc;
  if (numPr.length && kind === 'p') {
    const ilvl = val(find(numPr, 'w:ilvl')) || '0';
    const fmt = (ctx.numbering[val(find(numPr, 'w:numId'))] || {})[ilvl];
    blk.kind = 'li';
    blk.level = Number(ilvl);
    blk.ordered = fmt && fmt !== 'bullet' && fmt !== 'none';
  }
  return blk;
}

function table(tbl, ctx) {
  const rows = findAll(kids(tbl), 'w:tr').map((tr) =>
    findAll(kids(tr), 'w:tc').map((tc) => findAll(kids(tc), 'w:p').map((p) => paragraph(p, ctx)).map((b) => b.runs)));
  return { kind: 'table', rows };
}

const strip = (t) => t.replace(/^[\u25C6\u25B8\s]+|[\u25C6\s]+$/g, '').trim();

export async function parseDocx(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const read = async (p) => (zip.file(p) ? zip.file(p).async('string') : null);
  const ctx = { styles: parseStyles(await read('word/styles.xml')), numbering: parseNumbering(await read('word/numbering.xml')) };
  const xml = await read('word/document.xml');
  const doc = parser.parse(xml);
  const body = kids(find(kids(find(doc, 'w:document')), 'w:body'));
  let blocks = [];
  for (const n of body) {
    const t = tagOf(n);
    if (t === 'w:p') blocks.push(paragraph(n, ctx));
    else if (t === 'w:tbl') blocks.push(table(n, ctx));
  }
  blocks = blocks.filter((b) => b.kind === 'table' || b.text.trim() !== '');
  let title = null, postada = '', atualizada = '', categories = [];
  if (blocks[0] && blocks[0].kind === 'title') { title = blocks.shift().text.trim(); }
  if (blocks[0] && /^Postada:|^Atualizada:/.test(blocks[0].text)) {
    const s = blocks.shift().text;
    postada = (s.match(/Postada:\s*([^·]+)/) || [])[1]?.trim() || '';
    atualizada = (s.match(/Atualizada:\s*(.+)$/) || [])[1]?.trim() || '';
  }
  const last = blocks[blocks.length - 1];
  if (last && /^Categorias?:/.test(last.text)) {
    categories = blocks.pop().text.replace(/^Categorias?:\s*/, '').split(',').map((c) => c.trim()).filter(Boolean);
  }
  for (const b of blocks) if (/^h[1-6]$/.test(b.kind)) { b.text = strip(b.text); b.runs = [{ t: b.text, b: true, i: false }]; }
  return { title, postada, atualizada, categories, blocks, foto: await fotoDaInfobox(zip, xml, read) };
}

// Foto da Infobox: a primeira imagem que estiver dentro de uma tabela (ou caixa de texto) do documento.
const TIPOS = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' };
async function fotoDaInfobox(zip, xml, read) {
  if (!xml || !xml.includes('r:embed')) return null;
  const caixas = [...xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>|<w:txbxContent>[\s\S]*?<\/w:txbxContent>/g)].map((m) => m[0]);
  let rid = null;
  for (const c of caixas) { const m = c.match(/<a:blip\b[^>]*r:embed="([^"]+)"/); if (m) { rid = m[1]; break; } }
  if (!rid) return null;
  const rels = await read('word/_rels/document.xml.rels');
  const alvo = rels && (rels.match(new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*Target="([^"]+)"`)) || rels.match(new RegExp(`<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${rid}"`)));
  if (!alvo) return null;
  const caminho = alvo[1].startsWith('/') ? alvo[1].slice(1) : 'word/' + alvo[1].replace(/^\.\//, '');
  const arq = zip.file(caminho);
  const ext = (caminho.split('.').pop() || '').toLowerCase();
  if (!arq || !TIPOS[ext]) return null;
  return { tipo: TIPOS[ext], dados: await arq.async('nodebuffer') };
}
