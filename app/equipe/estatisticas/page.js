import Link from 'next/link';
import { clienteServidor } from '../../../lib/supabase/server';
import { loadWiki } from '../../../lib/wiki';
import { CARGOS } from '../../../lib/viewer';

export const metadata = { title: 'Estatísticas · Equipe' };
const PERIODOS = [['semana', '7 dias', 7], ['mes', '30 dias', 30], ['tri', '90 dias', 90], ['tudo', 'Desde o início', 3650]];
const dataCurta = (d) => (d ? new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—');

function Barras({ dias }) {
  const max = Math.max(1, ...dias.map((d) => Math.max(d.visitas, d.mensagens)));
  return (
    <div className="barras" role="img" aria-label="Visualizações e mensagens por dia">
      {dias.map((d) => (
        <div key={d.dia} className="barra-dia" title={`${new Date(d.dia + 'T12:00').toLocaleDateString('pt-BR')}: ${d.visitas} visualizações, ${d.mensagens} mensagens`}>
          <span className="b-vis" style={{ height: `${(d.visitas / max) * 100}%` }} />
          <span className="b-msg" style={{ height: `${(d.mensagens / max) * 100}%` }} />
        </div>
      ))}
    </div>
  );
}

export default async function Estatisticas({ searchParams }) {
  const sp = await searchParams;
  const per = PERIODOS.find((p) => p[0] === sp?.periodo) || PERIODOS[1];
  const sb = await clienteServidor();
  const desde = new Date(Date.now() - per[2] * 86400000).toISOString();
  const [{ data: e, error }, w] = await Promise.all([sb.rpc('estatisticas_gerais', { p_desde: desde }), loadWiki('equipe')]);
  if (error) return <div className="msg erro">{/estatisticas_gerais/.test(error.message) ? 'Falta rodar o etapa-6.sql no Supabase.' : error.message}</div>;
  const nomeWiki = (s) => w.bySlug[s]?.name || s;
  const total = Object.values(e.membros).reduce((a, b) => a + b, 0);
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="row">{PERIODOS.map(([k, t]) => <Link key={k} className={`btn ${k === per[0] ? 'on' : ''}`} href={`/equipe/estatisticas?periodo=${k}`}>{t}</Link>)}</div>
      <div className="grid">
        {[[total, 'Membros', Object.entries(e.membros).map(([c, n]) => `${n} ${(CARGOS[c] || c).toLowerCase()}`).join(' · ')],
          [e.novos_membros, 'Novos membros no período'], [e.capitulos_periodo, 'Capítulos no período', `${e.capitulos} no total`],
          [e.mensagens_periodo, 'Mensagens nas sessões']].map(([n, t, s]) => (
          <div key={t} className="card"><div className="small muted">{t}</div><div style={{ fontSize: 26, fontWeight: 700 }}>{n}</div>{s && <div className="small muted">{s}</div>}</div>
        ))}
      </div>
      {e.por_dia.length > 1 && (
        <section className="card">
          <h2 style={{ fontSize: 16, marginTop: 0 }}>Por dia</h2>
          <Barras dias={e.por_dia} />
          <div className="small muted row" style={{ gap: 14, marginTop: 6 }}><span><span className="leg b-vis" /> Visualizações das wikis</span><span><span className="leg b-msg" /> Mensagens nas sessões</span></div>
        </section>
      )}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
        <section className="card">
          <h2 style={{ fontSize: 16, marginTop: 0 }}>Jogadores nas sessões</h2>
          <table className="tabela"><thead><tr><th>Jogador</th><th>Capítulos</th><th>A.P.</th><th>🎲</th><th>Último</th></tr></thead>
            <tbody>{e.jogadores.map((j) => <tr key={j.id}><td><Link className="wl" href={`/membros/${j.id}`}>{j.nome}</Link></td><td>{j.capitulos}</td><td>{j.aps}</td><td>{j.dados}</td><td>{dataCurta(j.ultimo)}</td></tr>)}</tbody></table>
          {!e.jogadores.length && <p className="small muted">Nenhum jogador ainda.</p>}
        </section>
        <section className="card">
          <h2 style={{ fontSize: 16, marginTop: 0 }}>Quem mais lê</h2>
          <table className="tabela"><thead><tr><th>Membro</th><th>Lidas inteiras</th><th>Páginas</th><th>Tempo</th></tr></thead>
            <tbody>{e.leitores.map((l) => <tr key={l.id}><td><Link className="wl" href={`/membros/${l.id}`}>{l.nome}</Link></td><td>{l.inteiras}</td><td>{l.paginas}</td><td>{l.minutos} min</td></tr>)}</tbody></table>
          {!e.leitores.length && <p className="small muted">Ninguém leu no período.</p>}
        </section>
        <section className="card">
          <h2 style={{ fontSize: 16, marginTop: 0 }}>Wikis mais vistas</h2>
          <ol className="small" style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 4 }}>{e.wikis.map((x) => <li key={x.slug}><Link className="wl" href={`/wiki/${x.slug}`}>{nomeWiki(x.slug)}</Link> <span className="muted">· {x.n}</span></li>)}</ol>
          {!e.wikis.length && <p className="small muted">Sem visualizações no período.</p>}
          <p className="small" style={{ marginBottom: 0 }}><Link className="wl" href="/equipe/visitas">Ver todas as visualizações ›</Link></p>
        </section>
        <section className="card">
          <h2 style={{ fontSize: 16, marginTop: 0 }}>Mais ativos no SC</h2>
          <ol className="small" style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 4 }}>{e.chat.map((x) => <li key={x.id}><Link className="wl" href={`/membros/${x.id}`}>{x.nome}</Link> <span className="muted">· {x.n} mensagens</span></li>)}</ol>
          {!e.chat.length && <p className="small muted">Sem mensagens no SC no período.</p>}
        </section>
      </div>
    </div>
  );
}
