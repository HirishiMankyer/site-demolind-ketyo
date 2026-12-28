'use client';
import { useLayoutEffect, useRef, useState } from 'react';

// Campo de mensagem no estilo Telegram: uma linha que cresce sozinha,
// botões de formatação escondidos em "Aa", e o botão redondo de enviar.
export default function Compositor({ valor, setValor, onEnviar, desabilitado, placeholder, enterEnvia = false, esquerda = null, vazio = null, maxLinhas = 8 }) {
  const ref = useRef(null);
  const [formatar, setFormatar] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    el.style.height = 'auto';
    const linha = parseFloat(getComputedStyle(el).lineHeight) || 22;
    el.style.height = Math.min(el.scrollHeight, linha * maxLinhas + 16) + 'px';
  }, [valor, maxLinhas]);
  const envolver = (antes, depois = antes) => {
    const el = ref.current; if (!el) return;
    const a = el.selectionStart, b = el.selectionEnd;
    setValor(valor.slice(0, a) + antes + valor.slice(a, b) + depois + valor.slice(b));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + antes.length, b + antes.length); });
  };
  const travessao = () => {
    const el = ref.current; if (!el) return;
    const a = el.selectionStart, ini = valor.lastIndexOf('\n', a - 1) + 1;
    const pos = valor.slice(ini, a).trim() === '' ? ini : a;
    setValor(valor.slice(0, pos) + '— ' + valor.slice(pos));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(pos + 2, pos + 2); });
  };
  const tecla = (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); envolver('**'); }
    else if (mod && e.key.toLowerCase() === 'i') { e.preventDefault(); envolver('*'); }
    else if (e.key === 'Enter' && (mod || (enterEnvia && !e.shiftKey && !('ontouchstart' in window)))) { e.preventDefault(); if (valor.trim()) onEnviar(); }
  };
  const temTexto = !!valor.trim();
  return (
    <div className="compositor">
      {formatar && (
        <div className="comp-formatos" role="toolbar" aria-label="Formatação">
          <button type="button" className="btn" title="Negrito (Ctrl+B)" onClick={() => envolver('**')} disabled={desabilitado}><b>B</b></button>
          <button type="button" className="btn" title="Itálico (Ctrl+I)" onClick={() => envolver('*')} disabled={desabilitado}><i>I</i></button>
          <button type="button" className="btn" title="Travessão de diálogo" onClick={travessao} disabled={desabilitado}>—</button>
          <button type="button" className="btn" title="Aspas para pensamento" onClick={() => envolver('"')} disabled={desabilitado}>" "</button>
        </div>
      )}
      <div className="comp-linha">
        <button type="button" className="comp-ico" aria-pressed={formatar} onClick={() => setFormatar(!formatar)} title="Formatação" aria-label="Mostrar formatação">Aa</button>
        {esquerda}
        <textarea ref={ref} rows={1} value={valor} onChange={(e) => setValor(e.target.value)} onKeyDown={tecla} disabled={desabilitado} placeholder={placeholder} maxLength={8000} aria-label={placeholder} />
        {temTexto || !vazio
          ? <button type="button" className="comp-enviar" onClick={onEnviar} disabled={desabilitado || !temTexto} aria-label="Enviar" title="Enviar">
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z" /></svg>
            </button>
          : vazio}
      </div>
    </div>
  );
}
