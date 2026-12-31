'use client';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { clienteNavegador } from '../lib/supabase/browser';
import { dispositivoAtual } from '../lib/dispositivo';

// Avisa o site de que a pessoa está on-line e onde está (a cada 4 segundos e ao trocar de página).
function localDe(path) {
  if (typeof window !== 'undefined' && window.__dkLocal && window.__dkLocal.path === path) return window.__dkLocal.texto;
  if (path === '/') return 'na página inicial';
  if (path.startsWith('/wiki')) return 'na Wiki';
  if (path.startsWith('/sessoes')) return 'nas Sessões';
  if (path.startsWith('/biblioteca')) return 'na Biblioteca';
  if (path.startsWith('/membros')) return 'vendo os membros';
  if (path.startsWith('/equipe')) return 'no painel da equipe';
  return 'no site';
}

export default function Presenca() {
  const path = usePathname() || '/';
  useEffect(() => {
    const sb = clienteNavegador();
    if (!sb) return;
    const enviar = async () => {
      if (document.visibilityState === 'hidden') return;
      let { error } = await sb.rpc('marcar_presenca', { p_local: localDe(path), p_dispositivo: dispositivoAtual() });
      // antes de rodar o online-dispositivo.sql, a função ainda não conhece o aparelho
      if (error && /p_dispositivo|function/i.test(error.message)) ({ error } = await sb.rpc('marcar_presenca', { p_local: localDe(path) }));
      if (error) console.error('presença:', error.message);
      else window.dispatchEvent(new Event('dk-presenca'));
    };
    const t0 = setTimeout(enviar, 400); // dá tempo da página definir o local
    const t = setInterval(enviar, 4000); // a lista de on-line tira quem ficou 10 s sem sinal
    const vis = () => { if (document.visibilityState === 'hidden') fechou(); else enviar(); };
    document.addEventListener('visibilitychange', vis);
    const fechou = () => { try { fetch('/api/offline', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dispositivo: dispositivoAtual() }) }); } catch {} };
    window.addEventListener('pagehide', fechou);
    return () => { clearTimeout(t0); clearInterval(t); document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', fechou); };
  }, [path]);
  return null;
}
