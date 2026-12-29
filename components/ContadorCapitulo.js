'use client';
import Contador from './sessao/Contador';
import { useSessoesNaoLidas } from '../lib/sessoesNaoLidas';

// Balão vermelho de não lidas de um capítulo ao vivo (listas de sessões)
export default function ContadorCapitulo({ capitulo }) {
  const porCap = useSessoesNaoLidas();
  return <Contador itens={porCap[capitulo] || []} className="contador-lista" />;
}
