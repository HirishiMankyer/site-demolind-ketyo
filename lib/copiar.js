'use client';
import { paragrafos, trechos } from './fmt';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// HTML da mensagem com negrito, itálico, recuos e parágrafos (para colar no Word, Docs, e-mail…)
export function htmlDaMensagem(texto) {
  return paragrafos(texto).map((l) => {
    const m = /^[ \u00a0\t]+/.exec(l);
    const recuo = m ? m[0].replace(/\t/g, '\u00a0'.repeat(5)).replace(/ /g, '\u00a0') : '';
    const corpo = trechos(m ? l.slice(m[0].length) : l).map((r) => {
      let s = esc(r.t);
      if (r.b) s = `<b>${s}</b>`;
      if (r.i) s = `<i>${s}</i>`;
      return s;
    }).join('');
    return `<p style="margin:0 0 8pt">${recuo.replace(/\u00a0/g, '&nbsp;')}${corpo}</p>`;
  }).join('');
}

// Copia o texto: o HTML formatado e, para quem cola em texto simples, o texto com ** e *
export async function copiarMensagem(texto) {
  const html = htmlDaMensagem(texto);
  const simples = String(texto || '');
  try {
    if (window.ClipboardItem && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([simples], { type: 'text/plain' }) })]);
      return true;
    }
  } catch {}
  // reserva: seleciona um bloco formatado escondido e copia
  try {
    const div = document.createElement('div');
    div.innerHTML = html; div.setAttribute('contenteditable', 'true');
    Object.assign(div.style, { position: 'fixed', left: '-9999px', top: '0', whiteSpace: 'pre-wrap' });
    document.body.appendChild(div);
    const sel = window.getSelection(); const r = document.createRange(); r.selectNodeContents(div);
    sel.removeAllRanges(); sel.addRange(r);
    const ok = document.execCommand('copy');
    sel.removeAllRanges(); div.remove();
    if (ok) return true;
  } catch {}
  try { await navigator.clipboard.writeText(simples); return true; } catch { return false; }
}
