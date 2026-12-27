'use client';
import { useRef } from 'react';

// Campo de escrita com os botões Negrito, Itálico, Travessão e Aspas (padrão Discord).
export default function Editor({ valor, setValor, onEnviar, desabilitado, placeholder, linhas = 4, enterEnvia = false, autoFocus = false }) {
  const ref = useRef(null);
  const envolver = (antes, depois = antes) => {
    const el = ref.current; if (!el) return;
    const a = el.selectionStart, b = el.selectionEnd;
    const sel = valor.slice(a, b);
    const novo = valor.slice(0, a) + antes + sel + depois + valor.slice(b);
    setValor(novo);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + antes.length, b + antes.length); });
  };
  const travessao = () => {
    const el = ref.current; if (!el) return;
    const a = el.selectionStart;
    const inicioLinha = valor.lastIndexOf('\n', a - 1) + 1;
    const pos = valor.slice(inicioLinha, a).trim() === '' ? inicioLinha : a;
    const novo = valor.slice(0, pos) + '— ' + valor.slice(pos);
    setValor(novo);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(pos + 2, pos + 2); });
  };
  const tecla = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); envolver('**'); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') { e.preventDefault(); envolver('*'); }
    else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || (enterEnvia && !e.shiftKey))) { e.preventDefault(); onEnviar(); }
  };
  return (
    <div className="editor">
      <div className="ferramentas" role="toolbar" aria-label="Formatação">
        <button type="button" className="btn" title="Negrito (Ctrl+B)" onClick={() => envolver('**')} disabled={desabilitado}><b>B</b></button>
        <button type="button" className="btn" title="Itálico (Ctrl+I)" onClick={() => envolver('*')} disabled={desabilitado}><i>I</i></button>
        <button type="button" className="btn" title="Travessão de diálogo" onClick={travessao} disabled={desabilitado}>—</button>
        <button type="button" className="btn" title="Aspas para pensamento" onClick={() => envolver('"')} disabled={desabilitado}>"</button>
      </div>
      <textarea ref={ref} value={valor} onChange={(e) => setValor(e.target.value)} onKeyDown={tecla} rows={linhas} disabled={desabilitado} autoFocus={autoFocus} placeholder={placeholder} maxLength={8000} />
    </div>
  );
}
