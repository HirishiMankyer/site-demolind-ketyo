import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getViewer, ehEquipe, ehNarrador } from '../../lib/viewer';
import { clienteServidor } from '../../lib/supabase/server';

export const metadata = { title: 'Painel da equipe' };

export default async function EquipeLayout({ children }) {
  const v = await getViewer();
  if (!v) redirect('/entrar?para=/equipe');
  if (!ehEquipe(v)) redirect('/');
  const sb = await clienteServidor();
  const { count } = await sb.from('contas').select('perfil', { count: 'exact', head: true }).eq('situacao', 'pendente');
  const pendentes = count || 0;
  const { count: nAvisos } = await sb.from('avisos_membro').select('id', { count: 'exact', head: true }).eq('estado', 'pendente');
  return (
    <div className="wrap">
      <div className="row" style={{ marginBottom: 18 }}>
        <h1 style={{ fontSize: 24, margin: 0, marginRight: 12 }}>Painel da equipe</h1>
        <Link className="btn" href="/equipe/membros">Membros{pendentes > 0 && <span className="contador">{pendentes}</span>}</Link>
        <Link className="btn" href="/equipe/wikis">Wikis</Link>
        {ehNarrador(v) && <Link className="btn" href="/equipe/categorias">Categorias da Wiki</Link>}
        <Link className="btn" href="/mundo">🗺 Mundo (editor)</Link>
        <Link className="btn" href="/equipe/leitura">Leitura</Link>
        <Link className="btn" href="/equipe/leitores">📊 Leitores</Link>
        <Link className="btn" href="/equipe/visitas">Visualizações</Link>
        <Link className="btn" href="/equipe/estatisticas">Estatísticas</Link>
        <Link className="btn" href="/equipe/drive">Google Drive</Link>
        <Link className="btn" href="/equipe/apagadas">🗑 Apagadas</Link>
        {ehNarrador(v) && <Link className="btn" href="/equipe/lixeira">♻ Lixeira</Link>}
        <Link className="btn" href="/equipe/denuncias">🚩 Denúncias</Link>
        <Link className="btn" href="/equipe/avisos">⚠ Avisos{nAvisos > 0 && <span className="contador">{nAvisos}</span>}</Link>
        <Link className="btn" href="/equipe/filtro">🛡 Filtro de palavras</Link>
        {ehNarrador(v) && <Link className="btn" href="/equipe/copias">Cópias de segurança</Link>}
        <Link className="btn" href="/equipe/seguranca">🛡 Segurança</Link>
        {ehNarrador(v) && <Link className="btn" href="/equipe/conexoes">🔌 Conexões</Link>}
        {ehNarrador(v) && <Link className="btn" href="/equipe/registro">📋 Registro</Link>}
      </div>
      {children}
    </div>
  );
}
