import { redirect } from 'next/navigation';
import NovoCapitulo from '../../../components/sessao/NovoCapitulo';
import { getViewer, ehNarrador } from '../../../lib/viewer';
import { proximosNumeros, jogadoresComProtagonistas } from '../../../lib/sessoes';
import { clienteServidor } from '../../../lib/supabase/server';

export const metadata = { title: 'Novo capítulo' };

export default async function Novo({ searchParams }) {
  const { agenda: agendaId } = await searchParams;
  const v = await getViewer();
  if (!ehNarrador(v)) redirect('/sessoes');
  const [proximos, jogadores] = await Promise.all([proximosNumeros(), jogadoresComProtagonistas()]);
  let agenda = null;
  if (agendaId) {
    const sb = await clienteServidor();
    const { data } = await sb.from('agenda').select('*').eq('id', Number(agendaId)).maybeSingle();
    if (data?.capitulo) redirect(`/sessoes/${data.capitulo}`);
    agenda = data;
  }
  return (
    <div className="wrap" style={{ maxWidth: 820 }}>
      <h1 style={{ fontSize: 26, margin: '0 0 16px' }}>Novo capítulo</h1>
      {agenda && <p className="small muted" style={{ marginTop: -8 }}>Da sessão marcada: {agenda.titulo}. Escolha os protagonistas e abra o capítulo.</p>}
      <div className="card"><NovoCapitulo proximos={proximos} jogadores={jogadores} agenda={agenda} /></div>
    </div>
  );
}
