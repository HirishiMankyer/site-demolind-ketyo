// Ajudantes dos campos de escrita: formatar sem perder o lugar onde você está escrevendo.
export const RECUO = '\u00a0'.repeat(5); // 5 espaços que não somem (nem no envio, nem na tela)

// Troca o trecho [a, b) do campo por "texto" como se fosse digitado: mantém o lugar na tela,
// a rolagem do campo e o Ctrl+Z. Depois seleciona [selA, selB).
export function substituir(el, a, b, texto, selA, selB, setValor) {
  if (!el) return;
  const rolagem = el.scrollTop;
  el.focus();
  el.setSelectionRange(a, b);
  let ok = false;
  try { ok = document.execCommand('insertText', false, texto); } catch { ok = false; }
  if (!ok || el.value.slice(a, a + texto.length) !== texto) {
    el.setRangeText(texto, a, b, 'end');
    setValor?.(el.value);
  }
  el.setSelectionRange(selA, selB);
  el.scrollTop = rolagem;
  // garante que o cursor continua visível sem pular para o fim
  requestAnimationFrame(() => { el.scrollTop = rolagem; });
}

const estrelas = (v, i, passo) => { let n = 0; while (v[i + n * passo] === '*') n++; return n; };

// Negrito (**), itálico (*) e aspas: põe ou tira a marcação em volta da seleção.
export function envolver(el, antes, depois, setValor) {
  if (!el) return;
  const v = el.value, a = el.selectionStart, b = el.selectionEnd;
  const k = antes.length;
  if (antes === depois && /^\*+$/.test(antes)) {
    const n = Math.min(estrelas(v, a - 1, -1), estrelas(v, b, 1));
    const pode = n >= k && !(k === 1 && n === 2);
    if (pode && a !== b) return substituir(el, a - k, b + k, v.slice(a, b), a - k, b - k, setValor);
    const sel = v.slice(a, b);
    if (a !== b && sel.length > 2 * k && sel.startsWith(antes) && sel.endsWith(depois)) {
      const dentro = sel.slice(k, sel.length - k);
      return substituir(el, a, b, dentro, a, a + dentro.length, setValor);
    }
  }
  const sel = v.slice(a, b);
  substituir(el, a, b, antes + sel + depois, a + k, b + k, setValor);
}

// Recuo de parágrafo (Tab põe, Shift+Tab tira) na linha do cursor ou em todas as linhas selecionadas.
export function recuar(el, tirar, setValor) {
  if (!el) return;
  const v = el.value, a = el.selectionStart, b = el.selectionEnd;
  const ini = v.lastIndexOf('\n', a - 1) + 1;
  const ateB = b > a && v[b - 1] === '\n' ? b - 1 : b;
  let fim = v.indexOf('\n', ateB); if (fim < 0) fim = v.length;
  const bloco = v.slice(ini, fim);
  const varias = bloco.includes('\n');
  const novo = bloco.split('\n').map((l) => {
    if (tirar) return l.replace(/^[\u00a0 ]{1,5}/, '');
    if (varias && l.trim() === '') return l;
    return RECUO + l.replace(/^[ \u00a0\t]+/, '');
  }).join('\n');
  if (novo === bloco) return;
  if (a === b) { const p = Math.max(ini, a + (novo.length - bloco.length)); substituir(el, ini, fim, novo, p, p, setValor); }
  else substituir(el, ini, fim, novo, ini, ini + novo.length, setValor);
}

// No envio: espaços no começo do parágrafo viram espaços que não somem;
// com o recuo automático ligado, todo parágrafo ganha o recuo.
export function prepararRecuo(texto, automatico) {
  const t = String(texto || '');
  if (['-', '--'].includes(t.trim())) return t;
  return t.split('\n').map((l) => {
    if (l.trim() === '') return l;
    const m = /^[ \u00a0\t]+/.exec(l);
    if (automatico) return RECUO + (m ? l.slice(m[0].length) : l);
    if (m && m[0].length >= 2) return m[0].replace(/\t/g, RECUO).replace(/ /g, '\u00a0') + l.slice(m[0].length);
    return l;
  }).join('\n');
}

export const lerRecuoAuto = () => { try { return localStorage.getItem('dk-recuo-auto') === '1'; } catch { return false; } };
export const gravarRecuoAuto = (v) => { try { localStorage.setItem('dk-recuo-auto', v ? '1' : '0'); } catch {} };

// Travessão automático: "- fala" / "-- fala" / "– fala" no começo do parágrafo e " - " no meio viram "—"
export function converterTravessoes(texto) {
  const t = String(texto || '');
  if (['-', '--'].includes(t.trim())) return t;
  return t.split('\n').map((l) => l
    .replace(/^([\s\u00a0]*)(?:--?|–)(?=[\s\u00a0])/, '$1—')
    .replace(/([\s\u00a0])(?:--?|–)(?=[\s\u00a0])/g, '$1—')).join('\n');
}
export const lerTravessaoAuto = () => { try { return localStorage.getItem('dk-travessao-auto') === '1'; } catch { return false; } };
export const gravarTravessaoAuto = (v) => { try { localStorage.setItem('dk-travessao-auto', v ? '1' : '0'); } catch {} };
