'use client';
import { useState, useTransition } from 'react';
import { sincronizarAgora } from '../app/acoes/drive';

export default function SincronizarDrive() {
  const [pend, start] = useTransition();
  const [r, setR] = useState(null);
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <span><button className="btn primary" disabled={pend} onClick={() => start(async () => setR(await sincronizarAgora()))}>{pend ? 'Sincronizando…' : 'Sincronizar agora'}</button></span>
      {r?.ok && <span className="msg ok">{r.ok}</span>}
      {r?.erro && <span className="msg erro">{r.erro}</span>}
    </div>
  );
}
