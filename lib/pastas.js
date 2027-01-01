// Caminhos de categorias da Wiki com quantos níveis quiser: "Terminologia/Witsis/Menores"
export const SEP = '/';
// Uma página pode estar em várias pastas: o valor salvo é um texto (uma) ou uma lista (várias).
export const listaPastas = (v) => [...new Set((Array.isArray(v) ? v : [v]).map((x) => String(x || '').trim()).filter(Boolean))];
export const partes = (c) => String(c || '').split(SEP).filter(Boolean);
export const bonito = (c) => partes(c).join(' › ');
export const prefixos = (c) => partes(c).map((_, i, a) => a.slice(0, i + 1).join(SEP)); // A, A/B, A/B/C

// Todas as pastas, em ordem de árvore (cada uma seguida das filhas)
export function todasAsPastas(conf) {
  const out = [];
  const ir = (cam) => { out.push(cam); for (const f of conf.subpastas?.[cam] || []) ir(cam + SEP + f); };
  for (const p of conf.pastas || []) ir(p);
  return out;
}

// Aplica os renomes nível a nível ("Itens" → "Objetos", depois "Objetos/Velhos" → "Objetos/Antigos"…)
export function renomeada(caminho, conf) {
  const r = conf.renomes || {};
  let atual = '';
  for (const seg of partes(caminho)) {
    const cand = atual ? atual + SEP + seg : seg;
    atual = r[cand] || cand;
  }
  return atual;
}

// Troca o prefixo "antigo" por "novo" num caminho (ou devolve igual)
export const trocaPrefixo = (x, antigo, novo) => (x === antigo ? novo : String(x).startsWith(antigo + SEP) ? novo + String(x).slice(antigo.length) : x);

// Pasta que as categorias escritas no .docx ("Categorias: Witsis") indicam
export function pastaPelasCategorias(categorias, conf) {
  for (const c of categorias || []) if (conf.subcategorias && conf.subcategorias[c]) return renomeada(conf.subcategorias[c], conf);
  return renomeada((categorias || [])[0] || conf.pastas?.[0] || 'Terminologia', conf);
}
