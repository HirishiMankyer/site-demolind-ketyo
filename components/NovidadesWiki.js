'use client';
import { useRef, useState } from 'react';
import { useFora } from '../lib/useFora';

// Ícone 🆕 de uma wiki atualizada: abre o bloco "o que mudou" (com download em .docx)
export default function NovidadesWiki({ slug, nome, notas, quando, compacto = false }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef(null);
  useFora(aberto, () => setAberto(false), ref);
  if (!notas) return null;
  return (
    <span className="novidades" ref={ref}>
      <button type="button" className={`novidades-btn ${compacto ? 'compacto' : ''}`} title="O que mudou nesta atualização" aria-expanded={aberto}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setAberto(!aberto); }}>🆕{!compacto && ' O que mudou'}</button>
      {aberto && (
        <span className="novidades-pop" role="dialog" onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>
          <b>O que mudou em {nome}</b>
          {quando && <span className="small muted" style={{ display: 'block' }}>Atualizada em {quando}</span>}
          <span className="novidades-texto">{notas}</span>
          <span className="row" style={{ gap: 8, marginTop: 8 }}>
            <button type="button" className="btn" onClick={(e) => { e.preventDefault(); e.stopPropagation(); window.location.href = `/api/wiki/${slug}/novidades`; }}>⬇ Baixar .docx</button>
            <button type="button" className="btn" onClick={(e) => { e.preventDefault(); setAberto(false); }}>Fechar</button>
          </span>
        </span>
      )}
    </span>
  );
}
