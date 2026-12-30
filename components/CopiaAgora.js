'use client';
import { useState, useTransition } from 'react';
import { copiaAgora, conferirCopia } from '../app/acoes/backup';

export default function CopiaAgora() {
  const [pend, start] = useTransition();
  const [r, setR] = useState(null);
  return (
    <span className="row" style={{ gap: 10 }}>
      <button className="btn primary" disabled={pend} onClick={() => start(async () => setR(await copiaAgora()))}>{pend ? 'Fazendo a cópia…' : 'Fazer cópia agora'}</button>
      {r?.ok && <span className="msg ok">{r.ok}</span>}
      {r?.erro && <span className="msg erro">{r.erro}</span>}
    </span>
  );
}

// Abre a cópia e confere se tudo lê sem erro e se os números batem
export function ConferirCopia({ nome }) {
  const [pend, start] = useTransition();
  const [r, setR] = useState(null);
  const c = r?.ok;
  return (
    <span className="row" style={{ gap: 6 }}>
      <button className="btn" disabled={pend} onClick={() => start(async () => setR(await conferirCopia(nome)))}>{pend ? 'Conferindo…' : 'Conferir'}</button>
      {c && (c.ok ? <span className="small" style={{ color: '#16a34a' }}>✓ OK · {c.tabelas} tabelas, {c.linhas} linhas, {c.arquivos} arquivos</span>
        : <span className="small" style={{ color: '#dc2626' }}>⚠ {c.problemas.slice(0, 3).join('; ')}</span>)}
      {r?.erro && <span className="small" style={{ color: '#dc2626' }}>{r.erro}</span>}
    </span>
  );
}
