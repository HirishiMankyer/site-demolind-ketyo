'use client';
import { useEffect, useRef, useState } from 'react';
import { clienteNavegador } from '../lib/supabase/browser';
import { CANAIS } from '../lib/publicacoes';
import Contador from './sessao/Contador';

// Balão das abas Notícias e Extras no topo (com o detalhe por canal ao passar o mouse)
const loja = { dados: null, ouvintes: new Set(), ligada: false, t: null };
function ligar() {
  if (loja.ligada) return; const sb = clienteNavegador(); if (!sb) return; loja.ligada = true;
  const contar = () => { clearTimeout(loja.t); loja.t = setTimeout(async () => { const { data, error } = await sb.rpc('publicacoes_nao_lidas'); if (!error) { loja.dados = Object.fromEntries((data || []).map((x) => [x.canal, x.n])); loja.ouvintes.forEach((f) => f(loja.dados)); } }, 800); };
  sb.channel('contador-publicacoes').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'publicacoes' }, contar).subscribe();
  window.addEventListener('dk-pub-lido', contar);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') contar(); });
  contar();
}
export default function ContadorPublicacoes({ aba }) {
  const [d, setD] = useState(loja.dados);
  useEffect(() => { ligar(); loja.ouvintes.add(setD); return () => loja.ouvintes.delete(setD); }, []);
  if (!d) return null;
  return <Contador className="contador-topo" itens={CANAIS[aba].map((c) => ({ chave: c.k, rotulo: c.nome, n: d[c.k] || 0 }))} />;
}
