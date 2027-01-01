import Link from 'next/link';
import { rotuloCargo } from '../../lib/cargos';
import { getViewer, ehEquipe, CARGOS } from '../../lib/viewer';
import { buscarTudo } from '../../lib/busca';
import Avatar from '../../components/Avatar';

export const metadata = { title: 'Busca' };

function Marca({ t, q }) {
  const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const i = norm(t).indexOf(norm(q));
  if (i < 0 || !q) return t;
  return <>{t.slice(0, i)}<mark>{t.slice(i, i + q.length)}</mark>{t.slice(i + q.length)}</>;
}

export default async function Busca({ searchParams }) {
  const { q: bruto = '', so = '' } = await searchParams;
  const q = String(bruto).trim().slice(0, 80);
  const v = await getViewer();
  const r = await buscarTudo(q, ehEquipe(v));
  const total = r.wikis.length + r.capitulos.length + r.mensagens.length + r.membros.length;
  const abas = [['', 'Tudo', total], ['wikis', 'Wikis', r.wikis.length], ['capitulos', 'Capítulos', r.capitulos.length], ['sessoes', 'Nas sessões', r.mensagens.length], ['membros', 'Membros', r.membros.length]];
  const ver = (k) => !so || so === k;
  return (
    <div className="wrap" style={{ maxWidth: 860 }}>
      <h1 style={{ fontSize: 26, margin: '0 0 12px' }}>Busca</h1>
      <form action="/busca" className="row" style={{ flexWrap: 'nowrap', gap: 8 }}>
        <input className="input" name="q" defaultValue={q} placeholder="Wiki, capítulo, técnica, personagem, membro…" autoFocus aria-label="Buscar" style={{ flex: 1 }} />
        <button className="btn primary">Buscar</button>
      </form>
      {q.length >= 2 && (
        <div className="row" style={{ gap: 6, margin: '12px 0' }}>
          {abas.map(([k, t, n]) => <Link key={k} className={`btn ${so === k ? 'on' : ''}`} href={`/busca?q=${encodeURIComponent(q)}${k ? '&so=' + k : ''}`}>{t} · {n}</Link>)}
        </div>
      )}
      {q.length >= 2 && !total && <p className="muted">Nada encontrado para “{q}”.</p>}
      {ver('wikis') && r.wikis.length > 0 && (
        <section style={{ marginBottom: 18 }}>
          <h2 className="dk-faixa" style={{ background: '#3d5c5c', borderLeftColor: '#00384d' }}>WIKIS</h2>
          <div style={{ display: 'grid', gap: 8 }}>
            {r.wikis.map((x) => (
              <Link key={x.slug} href={`/wiki/${x.slug}`} className="card resultado">
                <b>{x.nome}</b>{x.estado !== 'publicada' && <span className="tag oculta">{x.estado === 'oculta' ? 'oculta' : 'rascunho'}</span>}
                <div className="small muted"><Marca t={x.trecho} q={q} /></div>
              </Link>
            ))}
          </div>
        </section>
      )}
      {ver('capitulos') && r.capitulos.length > 0 && (
        <section style={{ marginBottom: 18 }}>
          <h2 className="dk-faixa" style={{ background: '#002b80', borderLeftColor: '#001a4d' }}>CAPÍTULOS</h2>
          <div style={{ display: 'grid', gap: 8 }}>
            {r.capitulos.map((x) => <Link key={x.id} href={x.href} className="card resultado"><b>{x.titulo}</b>{x.trecho && <div className="small muted"><Marca t={x.trecho} q={q} /></div>}</Link>)}
          </div>
        </section>
      )}
      {ver('sessoes') && r.mensagens.length > 0 && (
        <section style={{ marginBottom: 18 }}>
          <h2 className="dk-faixa" style={{ background: '#4d4d4d', borderLeftColor: '#262626' }}>NAS SESSÕES</h2>
          <div style={{ display: 'grid', gap: 8 }}>
            {r.mensagens.map((m) => <Link key={m.id} href={m.href} className="card resultado"><span className="small muted">{m.onde} · {m.quem}</span><div className="small"><Marca t={m.trecho} q={q} /></div></Link>)}
          </div>
        </section>
      )}
      {ver('membros') && r.membros.length > 0 && (
        <section style={{ marginBottom: 18 }}>
          <h2 className="dk-faixa" style={{ background: '#5c3d5c', borderLeftColor: '#380038' }}>MEMBROS</h2>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
            {r.membros.map((p) => <Link key={p.id} href={`/membros/${p.id}`} className="card row" style={{ gap: 10, flexWrap: 'nowrap' }}><Avatar perfil={p} /><span><b>{p.nome}</b><div className="small muted">{rotuloCargo(p)}{p.protagonistas?.length ? ' · ' + p.protagonistas.join(', ') : ''}</div></span></Link>)}
          </div>
        </section>
      )}
    </div>
  );
}
