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
  const left = find(bdr, 'w:left'), top = find(bdr, 'w:top'), bottom = find(bdr, 'w:bottom');
  const numPr = kids(find(pPr, 'w:numPr'));
  const runs = mergeRuns(collectRuns(pk, []));
  const text = runs.map((r) => r.t).join('');
  const blk = { kind, runs, text };
  if (fill && fill !== 'auto') blk.fill = fill;
  if (jc) blk.align = jc;
  const bc = (left && attrs(left)['w:color']) || (top && attrs(top)['w:color']) || (bottom && attrs(bottom)['w:color']);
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
  const tk = kids(tbl);
  const tblPr = kids(find(tk, 'w:tblPr'));
  const legenda = val(find(tblPr, 'w:tblCaption')) || '';
  // cada célula guarda também a cor, se junta colunas, se tem imagem e o estilo dos parágrafos (para achar a infobox, as abas e as faixas de seção)
  const celulas = findAll(tk, 'w:tr').map((tr) => findAll(kids(tr), 'w:tc').map((tc) => {
    const tcPr = kids(find(kids(tc), 'w:tcPr'));
    const shd = find(tcPr, 'w:shd');
    const paras = findAll(kids(tc), 'w:p').map((p) => paragraph(p, ctx));
    return {
      span: Number(val(find(tcPr, 'w:gridSpan')) || 1),
      fill: shd && attrs(shd)['w:fill'] && attrs(shd)['w:fill'] !== 'auto' ? attrs(shd)['w:fill'] : null,
      img: JSON.stringify(tc).includes('a:blip'),
      paras,
      texto: paras.map((b) => b.text).join('\n').trim(),
      negrito: paras.some((b) => b.runs.length) && paras.every((b) => b.runs.every((r) => !r.t.trim() || r.b))
    };
  }));
  const rows = celulas.map((row) => row.map((c) => c.paras.map((b) => b.runs)));
  return { kind: 'table', rows, legenda, celulas };
}

// ---------- infobox, barra de abas e faixas de seção ----------
const caixaAlta = (t) => t && t === t.toUpperCase() && /\p{L}/u.test(t);
// Barra de abas: tabela de 1 linha com 2 ou mais células curtas em MAIÚSCULAS (legenda "Abas" no Word, quando houver)
function ehBarraAbas(b) {
  if (b.kind !== 'table' || b.celulas.length !== 1) return false;
  const cs = b.celulas[0];
  if (/^abas?$/i.test(b.legenda)) return true;
  return cs.length >= 2 && cs.every((c) => c.texto && c.texto.length <= 24 && caixaAlta(c.texto) && !c.img);
}
function lerAbas(b) {
  const cs = b.celulas[0];
  // a aba aberta é a de cor diferente das outras
  const conta = {}; for (const c of cs) conta[c.fill] = (conta[c.fill] || 0) + 1;
  const ativa = cs.find((c) => c.fill && conta[c.fill] === 1);
  return { nomes: cs.map((c) => c.texto), ativa: ativa?.texto || null };
}
// Infobox: tabela de 2 colunas que começa com o título numa célula só e tem linhas "rótulo | valor" (legenda "Ficha …" no Word)
function ehInfobox(b) {
  if (b.kind !== 'table' || !b.celulas.length) return false;
  if (/^ficha\b/i.test(b.legenda)) return true;
  const [pri, ...resto] = b.celulas;
  return pri.length === 1 && resto.filter((r) => r.length === 2).length >= 3 && resto.every((r) => r.length <= 2);
}
function lerInfobox(b) {
  const [pri, ...resto] = b.celulas;
  const ficha = { tipo: b.legenda.replace(/^ficha\s*[:\-–]?\s*/i, '').trim() || null, titulo: pri[0].texto.replace(/\n+/g, ' '), legenda: '', temImagem: false, grupos: [] };
  let grupo = null;
  const novoGrupo = (t) => { grupo = { titulo: t, linhas: [] }; ficha.grupos.push(grupo); };
  for (const r of resto) {
    if (r.length === 1) {
      const c = r[0];
      if (c.img) { ficha.temImagem = true; ficha.legenda = c.texto; continue; }
      if (!c.texto || /^\(preencher/i.test(c.texto)) continue;
      // faixa de grupo (texto em negrito e maiúsculas) ou valor que ocupa a linha inteira (ex.: FAMILIARES)
      if (c.negrito && caixaAlta(c.texto)) { novoGrupo(c.texto); continue; }
      if (!grupo) novoGrupo('');
      grupo.linhas.push({ rotulo: null, runs: c.paras.flatMap((p, i) => (i ? [{ t: '\n' }, ...p.runs] : p.runs)) });
    } else {
      const [k, v] = r;
      if (!v.texto || /^\(preencher/i.test(v.texto)) continue; // campo vazio não aparece
      if (!grupo) novoGrupo('');
      grupo.linhas.push({ rotulo: k.texto, runs: v.paras.flatMap((p, i) => (i ? [{ t: '\n' }, ...p.runs] : p.runs)) });
    }
  }
  ficha.grupos = ficha.grupos.filter((g) => g.linhas.length);
  return ficha;
}
// Faixa de seção feita com tabela (o estilo "faixa que esmaece"): 1 linha com um parágrafo de Título dentro
function faixaDeSecao(b) {
  if (b.kind !== 'table' || b.celulas.length !== 1) return null;
  for (const c of b.celulas[0]) {
    const h = c.paras.find((p) => /^h[1-6]$/.test(p.kind) && p.text.trim());
    if (h) return { ...h, fill: c.fill || h.fill, border: b.celulas[0].find((x) => x.fill && x !== c)?.fill || h.border };
  }
  return null;
}

// tira os enfeites do começo e do fim dos títulos (◆ ▸ ■ ❖ • 【 】 𒀖): o site desenha os dele
const strip = (t) => t.replace(/^[\u25C6\u25B8\u25A0\u2756\u2022\u3010\u{12016}\s]+|[\u25C6\u3011\s]+$/gu, '').trim();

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
  // faixas de seção em tabela viram título
  blocks = blocks.map((b) => faixaDeSecao(b) || b);
  // barra de abas e infobox: procuradas no começo do documento e tiradas do texto
  let abas = null, ficha = null;
  for (let i = 0; i < Math.min(blocks.length, 8); i++) {
    const b = blocks[i];
    if (!abas && ehBarraAbas(b)) { abas = lerAbas(b); blocks[i] = null; continue; }
    if (!ficha && ehInfobox(b)) { ficha = lerInfobox(b); blocks[i] = null; }
  }
  blocks = blocks.filter(Boolean);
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
  // as tabelas comuns seguem só com as linhas de texto
  for (const b of blocks) if (b.kind === 'table') { delete b.celulas; delete b.legenda; }
  return { title, postada, atualizada, categories, blocks, abas, ficha, foto: await fotoDaInfobox(zip, xml, read) };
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
