import Link from 'next/link';
import { notFound } from 'next/navigation';
import { loadWiki, buildTree, pageFolder } from '../../../lib/wiki';
import WikiReader from '../../../components/WikiReader';
import WikiTree from '../../../components/WikiTree';

export const dynamicParams = false;

export async function generateStaticParams() {
  const w = await loadWiki();
  return w.pages.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const w = await loadWiki();
  const p = w.bySlug[slug];
  return p ? { title: p.name, description: p.summary } : {};
}

export default async function WikiPage({ params }) {
  const { slug } = await params;
  const w = await loadWiki();
  const page = w.bySlug[slug];
  if (!page) notFound();
  const blocks = page.linked;
  const linked = new Set();
  for (const b of blocks) for (const r of b.runs || []) if (r.link) linked.add(r.link);
  const previews = Object.fromEntries([...linked].map((s) => [s, { name: w.bySlug[s].name, summary: w.bySlug[s].summary }]));
  const citedBy = w.citedBy[page.slug] || [];
  const folder = pageFolder(page, w.conf);

  return (
    <div className="wrap">
      <div className="layout">
        <aside className="side"><WikiTree tree={buildTree(w.pages, w.conf)} current={page.slug} /></aside>
        <main className="main">
          <div className="small muted">Wiki › {folder.replace('/', ' › ')}</div>
          <h1 style={{ margin: '6px 0 4px', fontSize: 30, fontWeight: 700, letterSpacing: 1 }}>{page.title}</h1>
          <div className="small muted" style={{ marginBottom: 16 }}>
            {page.file} {page.postada && <>· postada em {page.postada}</>} {page.atualizada && <>· atualizada em {page.atualizada}</>}
          </div>
          <WikiReader slug={page.slug} blocks={blocks} previews={previews} />
          <div className="card small" style={{ marginTop: 28 }}>
            <b>Citado em</b>
            <div style={{ marginTop: 6, lineHeight: 1.9 }}>
              {citedBy.length ? citedBy.map((c, i) => <span key={c.slug}>{i > 0 && ' · '}<Link className="wl" href={`/wiki/${c.slug}`}>{c.name}</Link></span>) : <span className="muted">Nenhuma outra página cita esta ainda.</span>}
            </div>
            <div className="muted" style={{ marginTop: 10 }}>Categorias: {page.categories.join(', ') || '—'}</div>
          </div>
        </main>
      </div>
    </div>
  );
}
