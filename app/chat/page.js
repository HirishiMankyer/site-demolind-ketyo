import { redirect } from 'next/navigation';
import ChatSalas from '../../components/ChatSalas';
import { getViewer, ehEquipe } from '../../lib/viewer';
import { clienteServidor } from '../../lib/supabase/server';

export const metadata = { title: 'Chat' };

export default async function Chat() {
  const v = await getViewer();
  if (!v) redirect('/entrar?para=/chat');
  const equipe = ehEquipe(v);
  const salas = ['publico', ...(equipe || v.perfil.protagonistas?.length ? ['protagonistas'] : []), ...(equipe ? ['editores'] : [])];
  const sb = await clienteServidor();
  const { data } = await sb.from('perfis').select('id, nome, foto_url, cargo, protagonistas');
  const membros = Object.fromEntries((data || []).map((p) => [p.id, p]));
  return (
    <div className="wrap" style={{ maxWidth: 900 }}>
      <h1 style={{ fontSize: 26, margin: '0 0 10px' }}>Chat</h1>
      <ChatSalas salas={salas} eu={v.id} equipe={equipe} membros={membros} />
    </div>
  );
}
