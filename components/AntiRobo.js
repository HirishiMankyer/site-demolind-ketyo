'use client';
import { useEffect, useRef } from 'react';

// Caixa "não sou um robô" (Cloudflare Turnstile). Só aparece quando a chave do site está no Vercel
// (NEXT_PUBLIC_TURNSTILE_SITE_KEY) — e então precisa estar ligada também no Supabase.
const CHAVE = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
export const antiRoboLigado = !!CHAVE;

export default function AntiRobo() {
  const caixa = useRef(null);
  useEffect(() => {
    if (!CHAVE) return;
    let id = null, vivo = true;
    const montar = () => { if (vivo && window.turnstile && caixa.current && id === null) id = window.turnstile.render(caixa.current, { sitekey: CHAVE, language: 'pt-br', theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light' }); };
    if (window.turnstile) montar();
    else {
      let s = document.getElementById('cf-turnstile');
      if (!s) { s = document.createElement('script'); s.id = 'cf-turnstile'; s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true; document.head.appendChild(s); }
      s.addEventListener('load', montar);
    }
    // cada código vale uma vez: depois de enviar o formulário, pede outro
    const form = caixa.current?.closest('form');
    const renovar = () => setTimeout(() => { if (id !== null) window.turnstile?.reset(id); }, 1500);
    form?.addEventListener('submit', renovar);
    return () => { vivo = false; form?.removeEventListener('submit', renovar); if (id !== null) window.turnstile?.remove(id); };
  }, []);
  if (!CHAVE) return null;
  return <div ref={caixa} style={{ minHeight: 65 }} />;
}
