'use client';
import { useRef } from 'react';
import { envolver as envolverCampo, recuar, substituir } from '../../lib/campoTexto';

// Campo de escrita com os botões Negrito, Itálico, Travessão e Aspas (padrão Discord).
export default function Editor({ valor, setValor, onEnviar, desabilitado, placeholder, linhas = 4, enterEnvia = false, autoFocus = false }) {
  const ref = useRef(null);
  const envolver = (antes, depois = antes) => envolverCampo(ref.current, antes, depois, setValor);
  const travessao = () => { const el = ref.current; if (!el) return; const p = el.selectionStart; substituir(el, p, p, '— ', p + 2, p + 2, setValor); };
  const tecla = (e) => {
    if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); recuar(ref.current, e.shiftKey, setValor); return; }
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
        <button type="button" className="btn" title="Recuo de parágrafo (Tab · Shift+Tab tira)" onClick={() => recuar(ref.current, false, setValor)} disabled={desabilitado}>⇥</button>
      </div>
      <textarea ref={ref} value={valor} onChange={(e) => setValor(e.target.value)} onKeyDown={tecla} rows={linhas} disabled={desabilitado} autoFocus={autoFocus} placeholder={placeholder} maxLength={8000} />
    </div>
  );
}
