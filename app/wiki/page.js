import { buildTree, pageFolder } from '../../lib/wiki';
import { wikiDoViewer } from '../../lib/publico';
import { minhasLeituras, marcasDeLeitura } from '../../lib/leituras';
import WikiTree from '../../components/WikiTree';
import WikiSearch from '../../components/WikiSearch';
import Link from 'next/link';

export const metadata = { title: 'Wiki' };

export default async function WikiIndex() {
  const { w, equipe } = await wikiDoViewer();
  const tree = buildTree(w.pages, w.conf);
  const marcas = marcasDeLeitura(await minhasLeituras(), w.pages);
  const lidas = marcas ? Object.values(marcas).filter((m) => m === 'inteira').length : 0;
  const pages = w.pages.map((p) => ({ name: p.name, slug: p.slug, summary: p.summary, estado: p.estado, folder: pageFolder(p, w.conf).replace('/', ' › ') }));
  return (
    <div className="wrap">
      <div className="layout">
        <aside className="side"><WikiTree tree={tree} marcas={marcas} /></aside>
        <main className="main">
          <h1 style={{ margin: '0 0 4px', fontSize: 28 }}>Wiki</h1>
          <p className="muted" style={{ marginTop: 0 }}>{w.pages.length} páginas. Cada página é um arquivo .docx.{marcas && <> Você leu <b>{lidas}</b> de {w.pages.length} por inteiro.</>}</p>
          {equipe && <p className="small" style={{ marginTop: -6 }}><Link className="wl" href="/equipe/wikis">Criar página nova ou ver ocultas e rascunhos</Link></p>}
          <WikiSearch pages={pages} />
          <h2 style={{ fontSize: 16, margin: '24px 0 10px' }}>Todas as páginas</h2>
          <div className="grid">
            {pages.map((p) => (
              <Link key={p.slug} href={`/wiki/${p.slug}`} className="card" style={{ display: 'block' }}>
                <div style={{ fontWeight: 600, color: 'var(--accent)' }}>{p.name}{p.estado !== 'publicada' && <span className={`tag ${p.estado}`}>{p.estado}</span>}</div>
                <div className="small muted" style={{ marginTop: 4, lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{p.summary}</div>
              </Link>
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}
