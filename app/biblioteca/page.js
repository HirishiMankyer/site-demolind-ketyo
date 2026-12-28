import Link from 'next/link';
import EnviarCapitulo from '../../components/biblioteca/EnviarCapitulo';
import { capitulosEncerrados } from '../../lib/biblioteca';
import { proximosNumeros } from '../../lib/sessoes';
import { getViewer, ehNarrador } from '../../lib/viewer';

export const metadata = { title: 'Biblioteca' };
const data = (d) => d ? new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '';

export default async function Biblioteca() {
  const [v, grupos] = await Promise.all([getViewer(), capitulosEncerrados()]);
  const narrador = ehNarrador(v);
  return (
    <div className="wrap" style={{ maxWidth: 900 }}>
      <h1 style={{ fontSize: 28, margin: '0 0 6px' }}>Biblioteca</h1>
      <p className="muted small" style={{ marginTop: 0 }}>Todos os capítulos encerrados de cada RPG, em ordem. Os capítulos abrem no modo livro. Enquanto a versão revisada não chega, o capítulo mostra o registro completo da sessão.</p>
      {narrador && (
        <details className="card" style={{ marginBottom: 20 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Publicar capítulo só de narração</summary>
          <div style={{ marginTop: 12 }}><EnviarCapitulo modo="narracao" proximos={await proximosNumeros()} /></div>
        </details>
      )}
      {!grupos.length && <div className="card small muted">Nenhum capítulo encerrado ainda.</div>}
      {grupos.map((g) => (
        <section key={g.rpg} style={{ marginBottom: 24 }}>
          <h2 className="dk-h1" style={{ background: g.base === 'Gaiden' ? '#7a4b1f' : '#3c3489', borderLeftColor: g.base === 'Gaiden' ? '#4a2d12' : '#26215c' }}>{g.rpg.toUpperCase()}</h2>
          <div className="list">
            {g.lista.map((c) => (
              <Link key={c.id} href={`/biblioteca/${c.id}`}>
                <span><b>Capítulo {c.numero}</b>{c.titulo ? ` · ${c.titulo}` : ''}</span>
                <span className="small muted">
                  {c.tipo === 'narracao' ? 'narração' : c.revisado ? 'versão revisada' : 'registro da sessão'} · {data(c.encerrado_em || c.criado_em)}
                </span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
