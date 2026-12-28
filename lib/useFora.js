'use client';
import { useEffect } from 'react';

// Fecha caixas, menus e painéis ao clicar/tocar fora, apertar Esc,
// trocar de aba ou sair da janela. `refs` são os elementos que contam como "dentro".
export function useFora(aberto, fechar, ...refs) {
  useEffect(() => {
    if (!aberto) return;
    const dentro = (alvo) => refs.some((r) => r?.current && r.current.contains(alvo));
    const toque = (e) => { if (!dentro(e.target)) fechar(); };
    const tecla = (e) => { if (e.key === 'Escape') fechar(); };
    const sumiu = () => { if (document.visibilityState === 'hidden') fechar(); };
    const saiu = () => fechar();
    // espera o clique que abriu terminar antes de escutar
    const t = setTimeout(() => document.addEventListener('pointerdown', toque, true), 0);
    document.addEventListener('keydown', tecla);
    document.addEventListener('visibilitychange', sumiu);
    window.addEventListener('blur', saiu);
    return () => { clearTimeout(t); document.removeEventListener('pointerdown', toque, true); document.removeEventListener('keydown', tecla); document.removeEventListener('visibilitychange', sumiu); window.removeEventListener('blur', saiu); };
  }, [aberto]); // eslint-disable-line
}
