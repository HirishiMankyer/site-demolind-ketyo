import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getViewer, ehNarrador } from '../../lib/viewer';
import { regrasDoSite } from '../../lib/regras';
import TextoRegras from '../../components/TextoRegras';
import EditarRegras from '../../components/EditarRegras';

export const metadata = { title: 'Regras' };

export default async function Regras() {
  const v = await getViewer();
  if (!v) redirect('/entrar?para=/regras');
  const r = await regrasDoSite();
  const aceita = Number(v.perfil.avisos?.regras_site) || 0;
  return (
    <div className="wrap" style={{ maxWidth: 900 }}>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <h1 style={{ margin: 0 }}>📜 Regras</h1>
        <div className="row small" style={{ gap: 6 }}>
          <Link className="btn" href="/chat">Regras do Chat (no Chat)</Link>
          <Link className="btn" href="/forum/regras">Regras do Fórum</Link>
          <Link className="btn" href="/noticias?canal=regulamentos">Regulamentos</Link>
        </div>
      </div>
      {!r ? <div className="msg erro">As regras ainda não foram criadas. (Falta rodar o regras-filtro-avisos.sql no Supabase.)</div> : (
        <>
          <p className="small muted" style={{ marginTop: 0 }}>Versão {r.versao}{r.atualizado_em && ` · atualizada em ${new Date(r.atualizado_em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`}{v.perfil.cargo !== 'narrador' && (aceita >= r.versao ? ' · ✅ você aceitou esta versão' : '')}</p>
          <section className="card"><TextoRegras texto={r.texto} termos={r.termos} /></section>
          {ehNarrador(v) && <EditarRegras texto={r.texto} termos={r.termos} />}
        </>
      )}
    </div>
  );
}
