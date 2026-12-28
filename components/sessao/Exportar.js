'use client';
import { useRef, useState } from 'react';
import { useFora } from '../../lib/useFora';

// Narrador/editores: baixar o histórico da cena (A.N., A.P. e dados) para revisar.
export default function Exportar({ capitulo }) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef(null);
  useFora(aberto, () => setAberto(false), caixa);
  const base = `/api/capitulo/${capitulo}/baixar?v=registro`;
  return (
    <span className="lixo-wrap" ref={caixa}>
      <button className="btn" aria-expanded={aberto} onClick={() => setAberto(!aberto)} title="Baixar o histórico da cena">⬇ Exportar</button>
      {aberto && (
        <div className="lixo-menu" role="menu">
          <a role="menuitem" href={`${base}&formato=revisao`} download onClick={() => setAberto(false)}>.docx para revisão <span className="small muted">(com A.N./A.P. e horário)</span></a>
          <a role="menuitem" href={`${base}&formato=livro`} download onClick={() => setAberto(false)}>.docx como livro <span className="small muted">(texto corrido)</span></a>
          <a role="menuitem" href={`${base}&formato=txt`} download onClick={() => setAberto(false)}>.txt <span className="small muted">(A.N: / A.P:)</span></a>
        </div>
      )}
    </span>
  );
}
