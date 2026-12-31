import 'server-only';
import { clienteServidor } from './supabase/server';

// Capítulos acontecendo agora (ao vivo ou pausados), com a última ação da cena.
export async function sessoesAoVivo() {
  const sb = await clienteServidor();
  if (!sb) return [];
  const { data: caps } = await sb.from('capitulos').select('id, rpg, gaiden_de, numero, titulo, estado, turno, protagonistas, criado_em, retorno_dia, retorno_hora').eq('tipo', 'sessao').neq('estado', 'encerrado').order('criado_em', { ascending: false }).limit(6);
  if (!caps?.length) return [];
  return Promise.all(caps.map(async (c) => {
    const { data } = await sb.from('mensagens').select('tipo, personagem, texto, criada_em').eq('capitulo', c.id).eq('canal', 'cena').in('tipo', ['an', 'ap']).eq('desfeita', false).eq('apagada', false).order('id', { ascending: false }).limit(1);
    return { ...c, ultima: data?.[0] || null };
  }));
}
