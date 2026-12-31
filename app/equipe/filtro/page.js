import Link from 'next/link';
import { clienteServidor } from '../../../lib/supabase/server';
import { getViewer, ehNarrador } from '../../../lib/viewer';
import FiltroTermos from '../../../components/FiltroTermos';

export const metadata = { title: 'Filtro de palavras · Equipe' };
export const dynamic = 'force-dynamic';

export default async function EquipeFiltro() {
  const v = await getViewer();
  const sb = await clienteServidor();
  const { data, error } = await sb.from('filtro_termos').select('termo, acao').order('termo');
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <section className="card">
        <h2 style={{ fontSize: 16, marginTop: 0 }}>🛡 Filtro de palavras</h2>
        <p className="small muted" style={{ margin: 0 }}>Vale para o Chat, o Fórum e os comentários (a equipe não passa pelo filtro). Toda mensagem barrada vai para <Link className="wl" href="/equipe/avisos">Equipe › Avisos</Link> para vocês analisarem. As listas aparecem também na página <Link className="wl" href="/regras">Regras</Link>, e qualquer mudança aqui vale na hora.</p>
      </section>
      {error ? <div className="msg erro">{/filtro_termos/.test(error.message) ? 'Falta rodar o regras-filtro-avisos.sql no Supabase.' : error.message}</div>
        : <FiltroTermos termos={data || []} narrador={ehNarrador(v)} />}
    </div>
  );
}
