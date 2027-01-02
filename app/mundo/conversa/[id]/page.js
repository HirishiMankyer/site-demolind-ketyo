import { notFound, redirect } from 'next/navigation';
import { getViewer, ehEquipe } from '../../../../lib/viewer';
import { clienteServidor } from '../../../../lib/supabase/server';
import { opcoesCondicoes } from '../../../../lib/mundoOpcoes';
import EditorConversa from '../../../../components/mundo/EditorConversa';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Conversa · Mundo' };

// Editor de uma conversa entre NPCs que dá para ouvir
export default async function PaginaConversa({ params }) {
  const { id } = await params;
  if (!/^\d{1,12}$/.test(id)) notFound();
  const v = await getViewer();
  if (!ehEquipe(v)) redirect('/mundo');
  const sb = await clienteServidor();
  const { data: conversa, error } = await sb.from('mundo_conversas').select('*').eq('id', Number(id)).maybeSingle();
  if (error) return <div className="wrap"><div className="msg erro">{/mundo_conversas/.test(error.message) ? 'Falta rodar o mundo-consequencias.sql no Supabase.' : error.message}</div></div>;
  if (!conversa) notFound();
  const { data: local } = await sb.from('mundo_locais').select('id, nome').eq('id', conversa.local).maybeSingle();
  const opcoes = await opcoesCondicoes(sb);
  return <EditorConversa conversa={conversa} local={local} opcoes={opcoes} />;
}
