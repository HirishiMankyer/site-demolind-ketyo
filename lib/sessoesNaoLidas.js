'use client';
import { useEffect, useState } from 'react';
import { clienteNavegador } from './supabase/browser';

// Nome de cada tipo de mensagem no balão
export const ROTULO_CANAL = { cena_ap: 'A.P.', cena_an: 'A.N.', sc: 'Chat S.C.', sp: 'Chat S.P.', objecao: 'Chat da Objeção' };
export const rotuloCanal = (chave, nome) => ROTULO_CANAL[chave] || (chave.startsWith('privada:') ? (nome ? `Privada · ${nome}` : 'Privada') : chave);

// Uma única busca e um único canal para a página inteira, por mais balões que existam
const loja = { dados: {}, ouvintes: new Set(), ligada: false, timer: null, sb: null };
function contar() {
  clearTimeout(loja.timer);
  loja.timer = setTimeout(async () => {
    const { data, error } = await loja.sb.rpc('sessoes_nao_lidas');
    if (error) return;
    const out = {};
    for (const x of data || []) (out[x.capitulo] ||= []).push({ chave: x.chave, rotulo: rotuloCanal(x.chave), n: x.n, grupo: x.rotulo });
    loja.dados = out;
    loja.ouvintes.forEach((f) => f(out));
  }, 900);
}
function ligar() {
  if (loja.ligada) return;
  loja.sb = clienteNavegador(); if (!loja.sb) return;
  loja.ligada = true;
  loja.sb.channel('contador-sessoes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'mensagens' }, contar)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'capitulos' }, contar)
    .subscribe();
  window.addEventListener('dk-sessao-lido', contar);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') contar(); });
  contar();
}

// Não lidas de todas as sessões abertas: { [capitulo]: [{ chave, rotulo, n, grupo }] }
export function useSessoesNaoLidas(ativo = true) {
  const [porCap, setPorCap] = useState(loja.dados);
  useEffect(() => {
    if (!ativo) return;
    ligar();
    loja.ouvintes.add(setPorCap); setPorCap(loja.dados);
    return () => { loja.ouvintes.delete(setPorCap); };
  }, [ativo]);
  return porCap;
}
