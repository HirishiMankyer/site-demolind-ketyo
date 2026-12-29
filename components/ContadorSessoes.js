'use client';
import Contador from './sessao/Contador';
import { useSessoesNaoLidas } from '../lib/sessoesNaoLidas';

// Balão da aba "Sessões" no topo: soma de todas as sessões abertas
export default function ContadorSessoes() {
  const porCap = useSessoesNaoLidas();
  return <Contador itens={Object.values(porCap).flat().map((i, k) => ({ ...i, chave: i.grupo + i.chave + k }))} className="contador-topo" />;
}
