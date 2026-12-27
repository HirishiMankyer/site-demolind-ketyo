import Link from 'next/link';
import { loadWiki } from '../../../lib/wiki';
import { clienteServidor } from '../../../lib/supabase/server';

export const metadata = { title: 'Visualizações · Equipe' };
const PERIODOS = [['dia', 'Hoje', 1], ['semana', '7 dias', 7], ['mes', '30 dias', 30], ['tudo', 'Desde o início', 3650]];

export default async function EquipeVisitas({ searchParams }) {
  const sp = await searchParams;
  const per = PERIODOS.find((p) => p[0] === sp?.periodo) || PERIODOS[2];
  const sb = await clienteServidor();
  const desde = per[0] === 'dia'
    ? new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) + 'T00:00:00-03:00')
    : new Date(Date.now() - per[2] * 86400000);
  const [w, { data, error }] = await Promise.all([loadWiki('equipe'), sb.rpc('estatisticas_visitas', { p_desde: desde.toISOString() })]);
  const linhas = data || [];
  const soma = (k) => linhas.reduce((a, l) => a + Number(l[k]), 0);
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="row">
        {PERIODOS.map(([k, t]) => <Link key={k} className={`btn ${k === per[0] ? 'on' : ''}`} href={`/equipe/visitas?periodo=${k}`}>{t}</Link>)}
      </div>
      {error && <div className="msg erro">{error.message}</div>}
      <div className="grid">
        {[['total', 'Visualizações'], ['leitores', 'De leitores'], ['jogadores', 'De jogadores'], ['visitantes', 'De visitantes sem conta']].map(([k, t]) => (
          <div key={k} className="card"><div className="small muted">{t}</div><div style={{ fontSize: 26, fontWeight: 700 }}>{soma(k)}</div></div>
        ))}
      </div>
      <section className="card">
        <h2 style={{ fontSize: 16, marginTop: 0 }}>Por página</h2>
        {!linhas.length ? <p className="small muted" style={{ margin: 0 }}>Nenhuma visualização neste período.</p> : (
          <table className="tabela"><thead><tr><th>Página</th><th>Total</th><th>Únicas</th><th>Leitores</th><th>Jogadores</th><th>Equipe</th><th>Visitantes</th></tr></thead>
            <tbody>{linhas.map((l) => (
              <tr key={l.slug}><td>{w.bySlug[l.slug] ? <Link className="wl" href={`/wiki/${l.slug}`}>{w.bySlug[l.slug].name}</Link> : l.slug}</td><td><b>{l.total}</b></td><td>{l.unicos}</td><td>{l.leitores}</td><td>{l.jogadores}</td><td>{l.equipe}</td><td>{l.visitantes}</td></tr>
            ))}</tbody></table>
        )}
        <p className="small muted" style={{ marginBottom: 0 }}>Uma visualização conta uma vez por pessoa e página a cada 30 minutos. "Únicas" são pessoas ou navegadores diferentes.</p>
      </section>
    </div>
  );
}
