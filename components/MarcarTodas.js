'use client';
import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { marcarLidas } from '../app/acoes/avisos';
export default function MarcarTodas() {
  const [p, start] = useTransition();
  const router = useRouter();
  return <button className="btn" disabled={p} onClick={() => start(async () => { await marcarLidas(null); router.refresh(); })}>Marcar todas como lidas</button>;
}
