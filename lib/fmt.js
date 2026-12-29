// Formatação das mensagens no padrão Discord: ***negrito e itálico***, **negrito**, *itálico*.
// Devolve trechos { t, b, i } para cada parágrafo; os links automáticos são aplicados depois.
const RE = /(\*\*\*([^*\n]+?)\*\*\*|\*\*([^*\n]+?)\*\*|\*([^*\n]+?)\*)/g;

export function trechos(linha) {
  const out = [];
  let last = 0, m;
  RE.lastIndex = 0;
  while ((m = RE.exec(linha))) {
    if (m.index > last) out.push({ t: linha.slice(last, m.index) });
    if (m[2] !== undefined) out.push({ t: m[2], b: true, i: true });
    else if (m[3] !== undefined) out.push({ t: m[3], b: true });
    else out.push({ t: m[4], i: true });
    last = m.index + m[0].length;
  }
  if (last < linha.length) out.push({ t: linha.slice(last) });
  return out;
}

// Divide em parágrafos. Se um negrito/itálico abre num parágrafo e só fecha num seguinte,
// ele é fechado no fim de cada parágrafo e reaberto no começo do próximo.
const MARCA = /\*\*\*|\*\*|\*/g;
export function paragrafos(texto) {
  const t = String(texto || '');
  const linhas = t.split(/\n/);
  // posição de cada marca no texto inteiro, para saber se uma marca aberta fecha mais adiante
  const marcas = []; let m; MARCA.lastIndex = 0;
  while ((m = MARCA.exec(t))) marcas.push({ i: m.index, k: m[0] });
  const fechaDepois = (desde, k) => marcas.some((x) => x.i > desde && (x.k === k || x.k === '***'));
  let b = false, it = false, pos = 0;
  const abre = () => (b && it ? '***' : b ? '**' : it ? '*' : '');
  const out = [];
  for (const linha of linhas) {
    const inicio = abre();
    let j = 0;
    MARCA.lastIndex = 0;
    while ((m = MARCA.exec(linha))) {
      const g = pos + m.index, k = m[0];
      if (k === '***') {
        if (b || it) { b = false; it = false; } else if (fechaDepois(g, '***')) { b = true; it = true; }
      } else if (k === '**') {
        if (b) b = false; else if (fechaDepois(g, '**')) b = true;
      } else if (it) it = false; else if (fechaDepois(g, '*')) it = true;
      j++;
    }
    pos += linha.length + 1;
    if (linha.trim() === '') continue;
    // só mexe quando a formatação atravessa parágrafos
    out.push(inicio || abre() ? inicio + linha + abre() : linha);
  }
  return out;
}

// Links automáticos no cliente, a partir do mapa termo → página.
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function montarLinker(termos) {
  const lista = Object.keys(termos || {}).sort((a, b) => b.length - a.length);
  if (!lista.length) return null;
  return { re: new RegExp(`(?<![\\p{L}\\p{N}])(${lista.map(esc).join('|')})(?![\\p{L}\\p{N}])`, 'gu'), termos };
}
export function comLinks(partes, linker) {
  if (!linker) return partes;
  const out = [];
  for (const p of partes) {
    let last = 0, m; const s = p.t;
    linker.re.lastIndex = 0;
    while ((m = linker.re.exec(s))) {
      if (m.index > last) out.push({ ...p, t: s.slice(last, m.index) });
      out.push({ ...p, t: m[1], link: linker.termos[m[1]] });
      last = m.index + m[1].length;
    }
    if (last < s.length) out.push({ ...p, t: s.slice(last) });
  }
  return out;
}
