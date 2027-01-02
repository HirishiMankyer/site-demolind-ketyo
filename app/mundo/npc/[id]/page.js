import { notFound, redirect } from 'next/navigation';
import { getViewer, ehEquipe } from '../../../../lib/viewer';
import { clienteServidor } from '../../../../lib/supabase/server';
import EditorNpc from '../../../../components/mundo/EditorNpc';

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
  // listas para as condições das falas e respostas
  const [ob, lo, np, fa, re, pr, ca] = await Promise.all([
    sb.from('mundo_objetos').select('id, nome, local').order('nome'),
    sb.from('mundo_locais').select('id, nome').order('nome'),
    sb.from('mundo_npcs').select('id, nome').order('nome'),
    sb.from('mundo_falas').select('id, npc, titulo, texto').order('npc').order('ordem').order('id'),
    sb.from('mundo_respostas').select('id, fala, texto').order('fala').order('ordem').order('id'),
    sb.from('protagonistas').select('id, nome').order('nome'),
    sb.from('capitulos').select('id, rpg, numero, titulo').eq('estado', 'encerrado').is('apagado_em', null).order('rpg').order('numero')
  ]);
  const opcoes = { objetos: ob.data || [], locais: lo.data || [], npcs: np.data || [], falas: fa.data || [], respostas: re.data || [], protagonistas: pr.data || [], capitulos: ca.data || [] };
  return <EditorNpc npc={npc} local={local} retratos={retratos || []} falas={falas || []} respostas={respostas || []} opcoes={opcoes} />;
}
