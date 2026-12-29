'use client';
import { useEffect, useRef } from 'react';

const ehToque = () => typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches;

// Quando um link (ou botão que troca de página) é tocado dentro de uma caixa aberta, a caixa fecha
// mas NÃO pode "voltar" no histórico — senão o celular desfaz a ida para a página nova.
let navegouEm = 0;
export const marcarNavegacao = () => { navegouEm = Date.now(); };
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => { const a = e.target?.closest?.('a[href]'); if (a && !a.target && !e.defaultPrevented) marcarNavegacao(); }, true);
}

// Fecha caixas, menus e painéis ao clicar/tocar fora, apertar Esc, trocar de aba ou sair da janela.
// No celular, o botão "voltar" do Android também fecha (em vez de sair da página).
// Uso: useFora(aberto, fechar, ref1, ref2, { blur: false, voltar: true })
export function useFora(aberto, fechar, ...args) {
  const opc = args.length && args[args.length - 1] && !('current' in args[args.length - 1]) ? args.pop() : {};
  const refs = args;
  const fecharRef = useRef(fechar); fecharRef.current = fechar;
  useEffect(() => {
    if (!aberto) return;
    const f = () => fecharRef.current();
    const dentro = (alvo) => refs.some((r) => r?.current && r.current.contains(alvo));
    const toque = (e) => { if (!dentro(e.target)) f(); };
    const tecla = (e) => { if (e.key === 'Escape') f(); };
    const sumiu = () => { if (document.visibilityState === 'hidden') f(); };
    const t = setTimeout(() => document.addEventListener('pointerdown', toque, true), 0);
    document.addEventListener('keydown', tecla);
    document.addEventListener('visibilitychange', sumiu);
    if (opc.blur !== false) window.addEventListener('blur', f);
    // botão voltar (celular)
    let marca = null;
    const voltou = () => { marca = null; f(); };
    if (opc.voltar !== false && ehToque()) {
      marca = 'dk-fora-' + Math.random().toString(36).slice(2);
      history.pushState({ ...(history.state || {}), dkFora: marca }, '');
      window.addEventListener('popstate', voltou);
    }
    return () => {
      clearTimeout(t); document.removeEventListener('pointerdown', toque, true); document.removeEventListener('keydown', tecla);
      document.removeEventListener('visibilitychange', sumiu); window.removeEventListener('blur', f); window.removeEventListener('popstate', voltou);
      // fechou por outro jeito (fora, Esc, ✕): tira a entrada extra do histórico — menos quando está indo para outra página
      if (marca && history.state?.dkFora === marca && Date.now() - navegouEm > 1500) history.back();
    };
  }, [aberto]); // eslint-disable-line
}
