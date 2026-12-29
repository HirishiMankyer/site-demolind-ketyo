'use client';
import { useEffect, useRef, useState } from 'react';
import { clienteNavegador } from './supabase/browser';

// Nome de cada tipo de mensagem no balão
export const ROTULO_CANAL = { cena_ap: 'A.P.', cena_an: 'A.N.', sc: 'Chat S.C.', sp: 'Chat S.P.', objecao: 'Chat da Objeção' };
export const rotuloCanal = (chave, nome) => ROTULO_CANAL[chave] || (chave.startsWith('privada:') ? (nome ? `Privada · ${nome}` : 'Privada') : chave);

// Não lidas de todas as sessões abertas: { [capitulo]: [{ chave, rotulo, n, grupo }] }
export function useSessoesNaoLidas(ativo = true) {
  const [porCap, setPorCap] = useState({});
  const t = useRef(null);
  useEffect(() => {
    if (!ativo) return;
    const sb = clienteNavegador(); if (!sb) return;
    let vivo = true;
    const contar = () => {
      clearTimeout(t.current);
      t.current = setTimeout(async () => {
        const { data, error } = await sb.rpc('sessoes_nao_lidas');
        if (!vivo || error) return;
        const out = {};
        for (const x of data || []) (out[x.capitulo] ||= []).push({ chave: x.chave, rotulo: rotuloCanal(x.chave), n: x.n, grupo: x.rotulo });
        setPorCap(out);
      }, 900);
    };
    contar();
    const c = sb.channel('contador-sessoes-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mensagens' }, contar)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'capitulos' }, contar)
      .subscribe();
    window.addEventListener('dk-sessao-lido', contar);
    const vis = () => { if (document.visibilityState === 'visible') contar(); };
    document.addEventListener('visibilitychange', vis);
    return () => { vivo = false; sb.removeChannel(c); window.removeEventListener('dk-sessao-lido', contar); document.removeEventListener('visibilitychange', vis); };
  }, [ativo]);
  return porCap;
}
