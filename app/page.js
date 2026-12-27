import Link from 'next/link';
import { loadWiki, pageFolder } from '../lib/wiki';
import { dataValor, dataCurta } from '../lib/datas';
import WikiSearch from '../components/WikiSearch';

export default async function Home() {
  const w = await loadWiki();
  const recentes = [...w.pages].sort((a, b) => dataValor(b.atualizada || b.postada) - dataValor(a.atualizada || a.postada)).slice(0, 8);
  const pages = w.pages.map((p) => ({ name: p.name, slug: p.slug, summary: p.summary, folder: pageFolder(p, w.conf).replace('/', ' › ') }));
  const sec = (title, a, b) => <h2 className="dk-h1" style={{ background: a, borderLeftColor: b, marginTop: 0 }}>{title}</h2>;

  return (
    <div className="wrap">
      <section style={{ borderRadius: 16, padding: '26px 28px', background: 'var(--hero)', color: '#fff', marginBottom: 24 }}>
        <div style={{ fontSize: 12, letterSpacing: 2, opacity: 0.85 }}>LIGHT NOVEL / RPG</div>
        <h1 style={{ margin: '6px 0 8px', fontSize: 34 }}>Demolind Ketyo</h1>
        <p style={{ margin: 0, maxWidth: 640, lineHeight: 1.6, opacity: 0.92 }}>A enciclopédia do universo de Demolind Ketyo. As sessões ao vivo e a Biblioteca de capítulos chegam nas próximas etapas do site.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
          <Link href="/wiki" style={{ padding: '11px 18px', borderRadius: 10, background: '#fff', color: '#26215c', fontWeight: 600 }}>Abrir a wiki</Link>
          <Link href="/wiki/caminho" style={{ padding: '11px 18px', borderRadius: 10, border: '1px solid rgba(255,255,255,.5)', fontWeight: 600 }}>Ler: Caminho</Link>
        </div>
      </section>

      <div className="layout">
        <main className="main">
          <div style={{ marginBottom: 24 }}><WikiSearch pages={pages} /></div>
          {sec('WIKIS ATUALIZADAS', '#669900', '#334d00')}
          <div className="list" style={{ marginBottom: 24 }}>
            {recentes.map((p) => (
              <Link key={p.slug} href={`/wiki/${p.slug}`}><span style={{ color: 'var(--accent)' }}>{p.name}</span><span className="small muted">{p.atualizada ? 'atualizada ' + dataCurta(p.atualizada) : 'postada ' + dataCurta(p.postada)}</span></Link>
            ))}
          </div>
          {sec('PRÓXIMAS SESSÕES', '#002b80', '#001a4d')}
          <div className="card small muted" style={{ marginBottom: 24 }}>A agenda das sessões entra junto com o cadastro e as notificações (etapa 3).</div>
        </main>
        <aside style={{ flex: '1 1 260px', maxWidth: 340, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card">
            <div style={{ fontWeight: 600, marginBottom: 8 }}>Na wiki</div>
            <div className="small muted" style={{ lineHeight: 1.8 }}>
              {w.conf.pastas.map((f) => {
                const n = w.pages.filter((p) => pageFolder(p, w.conf).split('/')[0] === f).length;
                return <div key={f} style={{ display: 'flex', justifyContent: 'space-between' }}><span>{f}</span><span>{n || '—'}</span></div>;
              })}
            </div>
          </div>
          <div className="card small muted" style={{ lineHeight: 1.6 }}>Progresso de leitura, membros on-line e notificações aparecem quando o login estiver no ar (etapas 2 e 3).</div>
        </aside>
      </div>
    </div>
  );
}
