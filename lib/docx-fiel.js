// Leitor "fiel ao Word" para os capítulos: guarda fontes, tamanhos, cores, recuos,
// espaçamentos, alinhamento, tabelas com cores e bordas, imagens, quebras de página
// e as margens de cada seção. Medidas em px (96 por polegada).
import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';

const parser = new XMLParser({ preserveOrder: true, ignoreAttributes: false, attributeNamePrefix: '', trimValues: false });
const tagOf = (n) => Object.keys(n).find((k) => k !== ':@');
const kids = (n) => (n ? n[tagOf(n)] || [] : []);
const attrs = (n) => (n && n[':@']) || {};
const find = (arr, tag) => (arr || []).find((n) => tagOf(n) === tag);
const findAll = (arr, tag) => (arr || []).filter((n) => tagOf(n) === tag);
const val = (n, a = 'w:val') => (n ? attrs(n)[a] : undefined);
const num = (v) => (v === undefined || v === null || v === '' ? undefined : Number(v));
const tw = (v) => (num(v) === undefined ? undefined : Math.round((num(v) / 15) * 100) / 100); // twips → px
const emu = (v) => Math.round(num(v) / 9525);                                                  // EMU → px
const cor = (v) => (v && v !== 'auto' && /^[0-9a-f]{6}$/i.test(v) ? '#' + v : undefined);
const on = (n) => !!n && !['0', 'false', 'off', 'none'].includes(String(val(n) ?? 'true'));
const limpo = (o) => { for (const k in o) if (o[k] === undefined) delete o[k]; return o; };

// ---------- propriedades ----------
function rProps(rPr, tema) {
  const p = {};
  if (!rPr) return p;
  const f = find(rPr, 'w:rFonts');
  if (f) {
    const a = attrs(f);
    p.fonte = a['w:ascii'] || a['w:hAnsi'] || (a['w:asciiTheme'] ? (a['w:asciiTheme'].startsWith('major') ? tema.titulo : tema.corpo) : undefined);
  }
  for (const [tag, k] of [['w:b', 'b'], ['w:i', 'i'], ['w:caps', 'caps'], ['w:smallCaps', 'versalete'], ['w:strike', 's']]) { const x = find(rPr, tag); if (x) p[k] = on(x); }
  const u = find(rPr, 'w:u'); if (u) p.u = val(u) && val(u) !== 'none';
  const sz = find(rPr, 'w:sz'); if (sz) p.pt = num(val(sz)) / 2;
  const c = find(rPr, 'w:color'); if (c) p.cor = cor(val(c));
  const sp = find(rPr, 'w:spacing'); if (sp) p.esp = tw(val(sp));
  const hl = find(rPr, 'w:shd'); if (hl) p.fundo = cor(attrs(hl)['w:fill']);
  const va = find(rPr, 'w:vertAlign'); if (va) p.va = val(va);
  return limpo(p);
}

function pProps(pPr) {
  const p = {};
  if (!pPr) return p;
  const jc = find(pPr, 'w:jc'); if (jc) p.align = { both: 'justify', distribute: 'justify', start: 'left', end: 'right' }[val(jc)] || val(jc);
  const ind = find(pPr, 'w:ind');
  if (ind) {
    const a = attrs(ind);
    p.esq = tw(a['w:left'] ?? a['w:start']); p.dir = tw(a['w:right'] ?? a['w:end']);
    if (a['w:firstLine'] !== undefined) p.primeira = tw(a['w:firstLine']);
    if (a['w:hanging'] !== undefined) p.primeira = -tw(a['w:hanging']);
  }
  const sp = find(pPr, 'w:spacing');
  if (sp) {
    const a = attrs(sp);
    if (a['w:before'] !== undefined) p.antes = tw(a['w:before']);
    if (a['w:after'] !== undefined) p.depois = tw(a['w:after']);
    if (a['w:line'] !== undefined) {
      const regra = a['w:lineRule'] || 'auto';
      if (regra === 'auto') p.linha = num(a['w:line']) / 240; else p.linhaPx = tw(a['w:line']);
    }
  }
  const shd = find(pPr, 'w:shd'); if (shd) p.fundo = cor(attrs(shd)['w:fill']);
  const bdr = kids(find(pPr, 'w:pBdr'));
  if (bdr.length) {
    p.bordas = {};
    for (const lado of ['top', 'left', 'bottom', 'right']) { const b = find(bdr, 'w:' + lado); if (b) p.bordas[lado] = borda(b); }
  }
  if (find(pPr, 'w:pageBreakBefore') && on(find(pPr, 'w:pageBreakBefore'))) p.quebraAntes = true;
  if (find(pPr, 'w:keepNext')) p.junto = true;
  return limpo(p);
}

function borda(b) {
  const a = attrs(b);
  if (!a['w:val'] || ['nil', 'none'].includes(a['w:val'])) return 'none';
  const px = Math.max(1, Math.round(((num(a['w:sz']) || 4) / 8) * 1.333));
  const estilo = a['w:val'] === 'double' ? 'double' : a['w:val'] === 'dotted' ? 'dotted' : a['w:val'] === 'dashed' ? 'dashed' : 'solid';
  return `${a['w:val'] === 'double' ? Math.max(3, px) : px}px ${estilo} ${cor(a['w:color']) || '#000'}`;
}

// ---------- estilos do documento ----------
function lerEstilos(xml, tema) {
  const out = { padraoP: {}, padraoR: {}, estilos: {} };
  if (!xml) return out;
  const raiz = kids(find(parser.parse(xml), 'w:styles'));
  const dd = kids(find(raiz, 'w:docDefaults'));
  out.padraoR = rProps(kids(find(kids(find(dd, 'w:rPrDefault')), 'w:rPr')), tema);
  out.padraoP = pProps(kids(find(kids(find(dd, 'w:pPrDefault')), 'w:pPr')));
  for (const s of findAll(raiz, 'w:style')) {
    const a = attrs(s), sk = kids(s);
    out.estilos[a['w:styleId']] = {
      tipo: a['w:type'], padrao: a['w:default'] === '1', nome: (val(find(sk, 'w:name')) || '').toLowerCase(),
      base: val(find(sk, 'w:basedOn')), p: pProps(kids(find(sk, 'w:pPr'))), r: rProps(kids(find(sk, 'w:rPr')), tema)
    };
  }
  return out;
}

function cadeia(est, id, campo, guarda = 0) {
  const s = est.estilos[id];
  if (!s || guarda > 12) return {};
  return { ...cadeia(est, s.base, campo, guarda + 1), ...s[campo] };
}

function nivelTitulo(est, id) {
  let cur = id, g = 0;
  while (cur && est.estilos[cur] && g++ < 12) {
    const n = est.estilos[cur].nome;
    if (n === 'title' || n === 'título') return 'titulo';
    const m = n.match(/^(?:heading|título)\s*([1-6])$/);
    if (m) return 'h' + m[1];
    cur = est.estilos[cur].base;
  }
  return null;
}

function lerTema(xml) {
  const t = { titulo: undefined, corpo: undefined };
  if (!xml) return t;
  const maj = xml.match(/<a:majorFont>[\s\S]*?<a:latin typeface="([^"]*)"/);
  const min = xml.match(/<a:minorFont>[\s\S]*?<a:latin typeface="([^"]*)"/);
  t.titulo = maj?.[1] || undefined; t.corpo = min?.[1] || undefined;
  return t;
}

// ---------- conteúdo ----------
function imagemDe(drawing) {
  const xml = JSON.stringify(drawing);
  const rid = (xml.match(/"r:embed":"([^"]+)"/) || [])[1];
  const ext = (xml.match(/"cx":"(\d+)","cy":"(\d+)"/) || []);
  if (!rid) return null;
  return { img: rid, w: ext[1] ? emu(ext[1]) : undefined, h: ext[2] ? emu(ext[2]) : undefined };
}

function runsDe(nodes, ctx, base, out) {
  for (const n of nodes || []) {
    const t = tagOf(n);
    if (t === 'w:r') {
      const rk = kids(n);
      const rPr = kids(find(rk, 'w:rPr'));
      const rStyle = val(find(rPr, 'w:rStyle'));
      const est = { ...base, ...(rStyle ? cadeia(ctx.est, rStyle, 'r') : {}), ...rProps(rPr, ctx.tema) };
      for (const c of rk) {
        const ct = tagOf(c);
        if (ct === 'w:t') out.push({ ...est, t: kids(c).map((x) => x['#text'] ?? '').join('') });
        else if (ct === 'w:tab' || ct === 'w:ptab') out.push({ ...est, t: '\t' });
        else if (ct === 'w:br' && val(c, 'w:type') === 'page') out.push({ quebra: true });
        else if (ct === 'w:br' || ct === 'w:cr') out.push({ ...est, t: '\n' });
        else if (ct === 'w:drawing' || ct === 'mc:AlternateContent') { const im = imagemDe(c); if (im) out.push(im); }
        else if (ct === 'w:pict') { const im = imagemDe(c); if (im) out.push(im); }
      }
    } else if (['w:del', 'w:pPr', 'w:moveFrom', 'w:proofErr', 'w:bookmarkStart', 'w:bookmarkEnd'].includes(t)) {
      continue;
    } else if (t && (t.startsWith('w:') || t.startsWith('mc:'))) {
      runsDe(kids(n), ctx, base, out);
    }
  }
  return out;
}

const mesmoEstilo = (a, b) => { const ka = Object.keys(a).filter((k) => k !== 't'), kb = Object.keys(b).filter((k) => k !== 't'); return ka.length === kb.length && ka.every((k) => a[k] === b[k]); };
function juntar(runs) {
  const out = [];
  for (const r of runs) {
    const u = out[out.length - 1];
    if (u && r.t !== undefined && u.t !== undefined && mesmoEstilo(u, r)) u.t += r.t; else if (r.t !== '' || r.img || r.quebra) out.push({ ...r });
  }
  return out;
}

function paragrafo(p, ctx) {
  const pk = kids(p);
  const pPr = kids(find(pk, 'w:pPr'));
  const sid = val(find(pPr, 'w:pStyle')) || ctx.estiloNormal;
  const estP = { ...ctx.est.padraoP, ...cadeia(ctx.est, sid, 'p'), ...pProps(pPr) };
  const baseR = { ...ctx.est.padraoR, ...cadeia(ctx.est, sid, 'r') };
  const runs = juntar(runsDe(pk, ctx, baseR, []));
  const nivel = nivelTitulo(ctx.est, sid);
  const marca = rProps(kids(find(pPr, 'w:rPr')), ctx.tema); // tamanho da linha vazia
  // quebras de página dentro do parágrafo viram blocos separados
  const partes = [[]];
  for (const r of runs) if (r.quebra) partes.push([]); else partes[partes.length - 1].push(r);
  const blocos = [];
  partes.forEach((rs, i) => {
    if (i > 0) blocos.push({ k: 'quebra' });
    if (!rs.length && partes.length > 1) return;
    const b = { k: 'p', e: estP, runs: rs, vazio: !rs.some((r) => r.img || (r.t && r.t.trim())), pt: baseR.pt || ctx.est.padraoR.pt || 11, fonte: baseR.fonte };
    if (marca.pt && b.vazio) b.pt = marca.pt;
    if (nivel) b.nivel = nivel;
    b.texto = rs.map((r) => r.t || '').join('');
    blocos.push(b);
  });
  if (estP.quebraAntes) blocos.unshift({ k: 'quebra' });
  return blocos;
}

function tabela(tbl, ctx) {
  const tk = kids(tbl);
  const tPr = kids(find(tk, 'w:tblPr'));
  const cols = findAll(kids(find(tk, 'w:tblGrid')), 'w:gridCol').map((g) => tw(val(g, 'w:w')) || 0);
  const jc = val(find(tPr, 'w:jc'));
  const bt = kids(find(tPr, 'w:tblBorders'));
  const padrao = {};
  for (const lado of ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']) { const b = find(bt, 'w:' + lado); if (b) padrao[lado] = borda(b); }
  const mar = kids(find(tPr, 'w:tblCellMar'));
  const pad = { esq: tw(val(find(mar, 'w:left') || find(mar, 'w:start'), 'w:w')) ?? 7.2, dir: tw(val(find(mar, 'w:right') || find(mar, 'w:end'), 'w:w')) ?? 7.2 };
  const linhas = findAll(tk, 'w:tr').map((tr) => {
    const trk = kids(tr);
    const altura = tw(val(find(kids(find(trk, 'w:trPr')), 'w:trHeight'))) || undefined;
    const celulas = findAll(trk, 'w:tc').map((tc) => {
      const ck = kids(tc);
      const cPr = kids(find(ck, 'w:tcPr'));
      const span = num(val(find(cPr, 'w:gridSpan'))) || 1;
      const bc = kids(find(cPr, 'w:tcBorders'));
      const bordas = {};
      for (const lado of ['top', 'left', 'bottom', 'right']) { const b = find(bc, 'w:' + lado) || find(bc, 'w:' + ({ left: 'start', right: 'end' }[lado] || lado)); bordas[lado] = b ? borda(b) : (padrao[lado] || 'none'); }
      const blocos = [];
      for (const n of ck) { const t = tagOf(n); if (t === 'w:p') blocos.push(...paragrafo(n, ctx).filter((b) => b.k === 'p')); else if (t === 'w:tbl') blocos.push(tabela(n, ctx)); }
      return limpo({ span, w: tw(val(find(cPr, 'w:tcW'), 'w:w')), fundo: cor(attrs(find(cPr, 'w:shd'))['w:fill']), bordas, va: val(find(cPr, 'w:vAlign')), blocos });
    });
    return limpo({ altura, celulas });
  });
  return limpo({ k: 'tabela', align: jc === 'center' ? 'center' : jc === 'right' || jc === 'end' ? 'right' : undefined, cols, pad, linhas });
}

function secaoDe(sectPr) {
  const sk = kids(sectPr);
  const pg = attrs(find(sk, 'w:pgSz')), m = attrs(find(sk, 'w:pgMar'));
  return {
    largura: tw(pg['w:w']) || 794, altura: tw(pg['w:h']) || 1123,
    margens: { top: tw(m['w:top']) ?? 96, right: tw(m['w:right']) ?? 96, bottom: tw(m['w:bottom']) ?? 96, left: tw(m['w:left']) ?? 96 }
  };
}

export async function lerCapituloDocx(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const ler = async (p) => (zip.file(p) ? zip.file(p).async('string') : null);
  const tema = lerTema(await ler('word/theme/theme1.xml'));
  const est = lerEstilos(await ler('word/styles.xml'), tema);
  const estiloNormal = Object.entries(est.estilos).find(([, s]) => s.tipo === 'paragraph' && s.padrao)?.[0];
  const ctx = { est, tema, estiloNormal };
  const doc = parser.parse(await ler('word/document.xml'));
  const corpo = kids(find(kids(find(doc, 'w:document')), 'w:body'));
  const secoes = [];
  let atual = [];
  for (const n of corpo) {
    const t = tagOf(n);
    if (t === 'w:p') {
      atual.push(...paragrafo(n, ctx));
      const sp = find(kids(find(kids(n), 'w:pPr')), 'w:sectPr');
      if (sp) { secoes.push({ ...secaoDe(sp), blocos: atual }); atual = []; }
    } else if (t === 'w:tbl') atual.push(tabela(n, ctx));
    else if (t === 'w:sectPr') { secoes.push({ ...secaoDe(n), blocos: atual }); atual = []; }
  }
  if (atual.length) secoes.push({ ...secaoDe(null), blocos: atual });
  // imagens usadas
  const rels = (await ler('word/_rels/document.xml.rels')) || '';
  const midia = {};
  for (const m of rels.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = (m[1].match(/Id="([^"]+)"/) || [])[1], alvo = (m[1].match(/Target="([^"]+)"/) || [])[1];
    if (!id || !alvo || !/\.(png|jpe?g|gif|webp|bmp)$/i.test(alvo)) continue;
    const caminho = alvo.startsWith('/') ? alvo.slice(1) : 'word/' + alvo.replace(/^\.\//, '');
    const arq = zip.file(caminho);
    if (arq) midia[id] = { tipo: 'image/' + alvo.split('.').pop().toLowerCase().replace('jpg', 'jpeg'), dados: await arq.async('nodebuffer') };
  }
  return { secoes, midia, padraoFonte: est.padraoR.fonte || tema.corpo, padraoPt: est.padraoR.pt || 11 };
}
