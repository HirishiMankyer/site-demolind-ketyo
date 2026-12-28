import { redirect } from 'next/navigation';
import ChatApp from '../../components/chat/ChatApp';
import { getViewer, ehEquipe, ehNarrador } from '../../lib/viewer';
import { clienteServidor } from '../../lib/supabase/server';

export const metadata = { title: 'Chat' };

export default async function Chat({ searchParams }) {
  const sp = await searchParams;
  const v = await getViewer();
  if (!v) redirect('/entrar?para=/chat');
  const equipe = ehEquipe(v);
  const salas = ['publico', ...(equipe || v.perfil.protagonistas?.length ? ['protagonistas'] : []), ...(equipe ? ['editores'] : [])];
  const sb = await clienteServidor();
  const [{ data }, { data: regras }] = await Promise.all([
    sb.from('perfis').select('id, nome, foto_url, cargo, protagonistas'),
    sb.from('site_textos').select('texto, versao').eq('chave', 'regras_chat').maybeSingle()
  ]);
  const membros = Object.fromEntries((data || []).map((p) => [p.id, p]));
  return (
    <ChatApp salas={salas} eu={v.id} equipe={equipe} narrador={ehNarrador(v)} membros={membros}
      regras={regras || { texto: '', versao: 0 }} aceitas={Number(v.perfil.avisos?.regras_aceitas) || 0} prefsIniciais={v.perfil.avisos?.chat}
      inicial={{ sala: sp?.sala, conversa: sp?.conversa }} />
  );
}
