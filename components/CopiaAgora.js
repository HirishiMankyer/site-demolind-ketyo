'use client';
import { useState, useTransition } from 'react';
import { copiaAgora } from '../app/acoes/backup';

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
