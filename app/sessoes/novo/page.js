import { redirect } from 'next/navigation';
import NovoCapitulo from '../../../components/sessao/NovoCapitulo';
import { getViewer, ehNarrador } from '../../../lib/viewer';
import { proximosNumeros, jogadoresComProtagonistas } from '../../../lib/sessoes';

export const metadata = { title: 'Novo capítulo' };

export default async function Novo() {
  const v = await getViewer();
  if (!ehNarrador(v)) redirect('/sessoes');
  const [proximos, jogadores] = await Promise.all([proximosNumeros(), jogadoresComProtagonistas()]);
  return (
    <div className="wrap" style={{ maxWidth: 820 }}>
      <h1 style={{ fontSize: 26, margin: '0 0 16px' }}>Novo capítulo</h1>
      <div className="card"><NovoCapitulo proximos={proximos} jogadores={jogadores} /></div>
    </div>
  );
}
