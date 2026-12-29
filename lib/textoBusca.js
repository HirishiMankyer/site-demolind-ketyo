// Ajudantes de busca usados no servidor e no navegador
export const normBusca = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const limpar = (t) => String(t || '').replace(/\*+/g, '').replace(/[\u00a0\s]+/g, ' ').trim();

// Trecho com a palavra buscada no meio
export function trechoBusca(texto, q, antes = 70, depois = 110) {
  const t = limpar(texto);
  const i = normBusca(t).indexOf(normBusca(q));
  if (i < 0) return t.slice(0, antes + depois) + (t.length > antes + depois ? '…' : '');
  const a = Math.max(0, i - antes), b = Math.min(t.length, i + q.length + depois);
  return (a > 0 ? '…' : '') + t.slice(a, b) + (b < t.length ? '…' : '');
}

// Divide o trecho em partes, marcando onde a busca aparece (sem ligar para acentos e maiúsculas)
export function partesBusca(texto, q) {
  const t = String(texto || ''), n = normBusca(t), k = normBusca(q);
  if (!k) return [{ t }];
  const out = []; let pos = 0, i;
  while ((i = n.indexOf(k, pos)) >= 0) {
    if (i > pos) out.push({ t: t.slice(pos, i) });
    out.push({ t: t.slice(i, i + k.length), achado: true });
    pos = i + k.length;
  }
  if (pos < t.length) out.push({ t: t.slice(pos) });
  return out;
}

// Padrão do ilike que ignora acentos: troca as letras que podem ter acento por "_"
export function padraoIlike(q) {
  return '%' + normBusca(q).replace(/[%_\\,()]/g, ' ').replace(/[aeiouc]/g, '_').trim() + '%';
}

export const contem = (texto, q) => normBusca(limpar(texto)).includes(normBusca(q.trim()));

// Comparação para achar um trecho na página (ignora acentos, maiúsculas e espaços repetidos)
export const normCmp = (s) => normBusca(s).replace(/\s+/g, ' ').trim();

// Lê ?t=…&q=… do endereço (vindo de uma busca) uma vez só
export function alvoDaBusca() {
  if (typeof window === 'undefined') return null;
  const p = new URLSearchParams(window.location.search);
  const q = p.get('q'); if (!q) return null;
  return { q, t: p.get('t') || q };
}

// No modo página: rola até a marcação dentro do parágrafo que tem o trecho e pisca o parágrafo
export function rolarAteTrecho(caixa, alvo) {
  if (!caixa || !alvo) return false;
  const nt = normCmp(alvo.t), nq = normCmp(alvo.q);
  const blocos = [...caixa.querySelectorAll('p, li, td, h1, h2, h3, h4, blockquote')];
  const el = blocos.find((b) => normCmp(b.textContent).includes(nt)) || blocos.find((b) => normCmp(b.textContent).includes(nq));
  if (!el) return false;
  (el.querySelector('mark') || el).scrollIntoView({ block: 'center', behavior: 'smooth' });
  el.classList.remove('achado'); void el.offsetWidth; el.classList.add('achado');
  return true;
}
