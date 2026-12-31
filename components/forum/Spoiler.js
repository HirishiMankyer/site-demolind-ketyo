'use client';
import { useState } from 'react';

// Conteúdo borrado até a pessoa escolher ver
export default function Spoiler({ aviso, children }) {
  const [ver, setVer] = useState(!aviso);
  if (ver) return children;
  return (
    <div className="spoiler-caixa">
      <div className="spoiler-borrado" aria-hidden="true">{children}</div>
      <button type="button" className="btn spoiler-btn" onClick={() => setVer(true)}>⚠ {aviso} · Clique para ver</button>
    </div>
  );
}
