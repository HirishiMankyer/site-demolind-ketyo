import { notFound, redirect } from 'next/navigation';
import { getViewer, ehEquipe } from '../../../../lib/viewer';
import { clienteServidor } from '../../../../lib/supabase/server';
import EditorNpc from '../../../../components/mundo/EditorNpc';
import { opcoesCondicoes } from '../../../../lib/mundoOpcoes';
import { comoMundo } from '../../../../lib/mundo';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'NPC · Mundo' };

// Editor de um NPC: dados, retratos (expressões), falas e respostas, e o teste da conversa
export default async function PaginaNpc({ params }) {
  const { id } = await params;
  if (!/^\d{1,12}$/.test(id)) notFound();
  const v = await getViewer();
  if (!ehEquipe(v)) redirect('/mundo');
  const sb = await clienteServidor();
  const { data: npc, error } = await sb.from('mundo_npcs').select('*').eq('id', Number(id)).maybeSingle();
  if (error) return <div className="wrap"><div className="msg erro">{/mundo_npcs/.test(error.message) ? 'Falta rodar o mundo-npcs.sql no Supabase.' : error.message}</div></div>;
  if (!npc) notFound();
  const [{ data: local }, { data: retratos }, { data: falas }] = await Promise.all([
    sb.from('mundo_locais').select('id, nome').eq('id', npc.local).maybeSingle(),
    sb.from('mundo_retratos').select('*').eq('npc', npc.id).order('ordem').order('id'),
    sb.from('mundo_falas').select('*').eq('npc', npc.id).order('ordem').order('id')
  ]);
  const ids = (falas || []).map((f) => f.id);
  const { data: respostas } = ids.length ? await sb.from('mundo_respostas').select('*').in('fala', ids).order('ordem').order('id') : { data: [] };
  const opcoes = await opcoesCondicoes(sb);
  const como = await comoMundo(sb, v, true);
  const { data: h } = await sb.rpc('mundo_meu_humor', { p_npc: npc.id, p_como: como.como });
  const humor = h ? { ...h, como: como.nome } : null;
  return <EditorNpc npc={npc} local={local} retratos={retratos || []} falas={falas || []} respostas={respostas || []} opcoes={opcoes} humor={humor} />;
}
