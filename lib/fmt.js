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

export const paragrafos = (texto) => String(texto || '').split(/\n/).filter((l) => l.trim() !== '');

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
