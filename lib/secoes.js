// Seções de uma wiki para o progresso de leitura: o texto antes do primeiro Título 1
// (se houver) e cada Título 1. O identificador é o mesmo da âncora do título.
import { slugify } from './slug.js';

const palavras = (t) => (t ? t.split(/\s+/).filter(Boolean).length : 0);
const textoDo = (b) => b.text || (b.rows ? b.rows.flat(2).map((r) => r.map((x) => x.t).join('')).join(' ') : '');

export function secoesDe(blocks) {
  const lista = [];
  const deBloco = new Array(blocks.length);
  let atual = null;
  blocks.forEach((b, i) => {
    if (b.kind === 'h1') {
      atual = { id: slugify(b.text) || `secao-${lista.length}`, titulo: b.text, palavras: 0, texto: '' };
      lista.push(atual);
    } else if (!atual && b.kind !== 'title') {
      atual = { id: '_inicio', titulo: 'Início', palavras: 0, texto: '' };
      lista.push(atual);
    }
    if (atual) { const t = textoDo(b); atual.palavras += palavras(t); atual.texto += '\n' + t; }
    deBloco[i] = atual ? atual.id : null;
  });
  // ids repetidos (dois títulos iguais) ganham sufixo
  const vistos = {};
  for (const s of lista) { vistos[s.id] = (vistos[s.id] || 0) + 1; if (vistos[s.id] > 1) s.id += '-' + vistos[s.id]; }
  return { lista, deBloco: deBloco.map((id, i) => id) };
}

// Segundos mínimos numa seção para contar como lida (leitura rápida, ~600 palavras por minuto, até 1 min).
// Basta para não contar quem só rola a página até o fim.
export const segundosMinimos = (s) => Math.max(3, Math.min(60, Math.round(s.palavras / 10)));

// Compara duas versões: seções novas e alteradas (pelo identificador do título).
export function mudancas(antigos, novos) {
  const velho = Object.fromEntries(antigos.map((s) => [s.id, s.texto.trim()]));
  const out = [];
  for (const s of novos) {
    if (!(s.id in velho)) out.push({ id: s.id, titulo: s.titulo, tipo: 'nova' });
    else if (velho[s.id] !== s.texto.trim()) out.push({ id: s.id, titulo: s.titulo, tipo: 'alterada' });
  }
  return out;
}
