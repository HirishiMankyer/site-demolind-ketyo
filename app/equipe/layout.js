import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getViewer, ehEquipe, ehNarrador } from '../../lib/viewer';

export const metadata = { title: 'Painel da equipe' };

export default async function EquipeLayout({ children }) {
  const v = await getViewer();
  if (!v) redirect('/entrar?para=/equipe');
  if (!ehEquipe(v)) redirect('/');
  return (
    <div className="wrap">
      <div className="row" style={{ marginBottom: 18 }}>
        <h1 style={{ fontSize: 24, margin: 0, marginRight: 12 }}>Painel da equipe</h1>
        <Link className="btn" href="/equipe/membros">Membros</Link>
        <Link className="btn" href="/equipe/wikis">Wikis</Link>
        {ehNarrador(v) && <Link className="btn" href="/equipe/categorias">Categorias da Wiki</Link>}
        <Link className="btn" href="/equipe/leitura">Leitura</Link>
        <Link className="btn" href="/equipe/visitas">Visualizações</Link>
        <Link className="btn" href="/equipe/estatisticas">Estatísticas</Link>
        <Link className="btn" href="/equipe/drive">Google Drive</Link>
        <Link className="btn" href="/equipe/apagadas">🗑 Apagadas</Link>
        {ehNarrador(v) && <Link className="btn" href="/equipe/lixeira">♻ Lixeira</Link>}
        <Link className="btn" href="/equipe/denuncias">🚩 Denúncias</Link>
        {ehNarrador(v) && <Link className="btn" href="/equipe/copias">Cópias de segurança</Link>}
      </div>
      {children}
    </div>
  );
}
