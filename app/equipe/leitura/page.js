import Link from 'next/link';
import { loadWiki } from '../../../lib/wiki';
import { secoesDe } from '../../../lib/secoes';
import { clienteServidor } from '../../../lib/supabase/server';
import { CARGOS } from '../../../lib/viewer';
import { progressoDe } from '../../../lib/leituras';

export const metadata = { title: 'Leitura · Equipe' };
const ORDEM = { jogador: 0, leitor: 1, editor: 2, narrador: 3 };
const data = (d) => d ? new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '—';
const min = (s) => s < 60 ? `${s} s` : `${Math.round(s / 60)} min`;

function situacao(l, page, ordem) {
  if (!l) return { texto: 'Não aberta', pct: 0 };
  const lidas = new Set(l.secoes);
  const desatualizada = l.versao < page.versao;
  const pct = desatualizada ? 0 : progressoDe(l);
  if (pct >= 100) return { texto: 'Lida inteira', pct: 100 };
  const ate = [...ordem].reverse().find((s) => lidas.has(s.id));
  return { texto: `${desatualizada ? `Leu a versão ${l.versao} · ` : ''}${ate ? `lida até "${ate.titulo}"` : 'aberta'}`, pct };
}

export default async function EquipeLeitura({ searchParams }) {
  const sp = await searchParams;
  const sb = await clienteServidor();
  const [w, { data: perfis }, { data: leituras }] = await Promise.all([
    loadWiki('equipe'),
    sb.from('perfis').select('id, nome, cargo, protagonistas'),
    sb.from('leituras').select('*').limit(20000)
  ]);
  const membros = [...(perfis || [])].sort((a, b) => ORDEM[a.cargo] - ORDEM[b.cargo] || a.nome.localeCompare(b.nome, 'pt-BR'));
  const porChave = Object.fromEntries((leituras || []).map((l) => [`${l.perfil}|${l.slug}`, l]));
  const ordemDe = (p) => secoesDe(p.blocks).lista;
  const pagina = sp?.pagina && w.bySlug[sp.pagina];
  const membro = sp?.membro && membros.find((m) => m.id === sp.membro);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <section className="card">
        <form className="row" action="/equipe/leitura">
          <label className="small" style={{ display: 'grid', gap: 4, flex: '1 1 240px' }}>Ver quem leu uma página
            <select className="input" name="pagina" defaultValue={pagina?.slug || ''}>
              <option value="">Escolha a página…</option>
              {w.pages.map((p) => <option key={p.slug} value={p.slug}>{p.name}{p.estado !== 'publicada' ? ` (${p.estado})` : ''}</option>)}
            </select>
          </label>
          <button className="btn" type="submit" style={{ alignSelf: 'flex-end' }}>Ver</button>
        </form>
        <form className="row" action="/equipe/leitura" style={{ marginTop: 10 }}>
          <label className="small" style={{ display: 'grid', gap: 4, flex: '1 1 240px' }}>Ver o que um membro leu
            <select className="input" name="membro" defaultValue={membro?.id || ''}>
              <option value="">Escolha o membro…</option>
              {membros.map((m) => <option key={m.id} value={m.id}>{m.nome} ({CARGOS[m.cargo]})</option>)}
            </select>
          </label>
          <button className="btn" type="submit" style={{ alignSelf: 'flex-end' }}>Ver</button>
        </form>
      </section>

      {pagina && (() => {
        const ordem = ordemDe(pagina);
        return (
          <section className="card">
            <h2 style={{ fontSize: 16, marginTop: 0 }}><Link className="wl" href={`/wiki/${pagina.slug}`}>{pagina.name}</Link> <span className="small muted">· versão {pagina.versao} · {ordem.length} seções</span></h2>
            <table className="tabela"><thead><tr><th>Membro</th><th>Cargo</th><th>Progresso</th><th>Situação</th><th>Tempo</th><th>Última leitura</th></tr></thead>
              <tbody>{membros.map((m) => {
                const l = porChave[`${m.id}|${pagina.slug}`]; const s = situacao(l, pagina, ordem);
                return <tr key={m.id}><td><Link href={`/equipe/leitura?membro=${m.id}`}>{m.nome}</Link></td><td>{CARGOS[m.cargo]}{m.protagonistas?.length ? ` · ${m.protagonistas.join(', ')}` : ''}</td><td>{s.pct}%</td><td>{s.texto}</td><td>{l ? min(l.segundos) : '—'}</td><td>{data(l?.atualizado_em)}</td></tr>;
              })}</tbody></table>
          </section>
        );
      })()}

      {membro && (() => {
        const lidasTodas = w.pages.map((p) => ({ p, l: porChave[`${membro.id}|${p.slug}`] }));
        const abertas = lidasTodas.filter((x) => x.l).sort((a, b) => new Date(b.l.atualizado_em) - new Date(a.l.atualizado_em));
        const inteiras = abertas.filter((x) => progressoDe(x.l) >= 100 && x.l.versao === x.p.versao).length;
        return (
          <section className="card">
            <h2 style={{ fontSize: 16, marginTop: 0 }}>{membro.nome} <span className="small muted">· leu {inteiras} de {w.pages.length} por inteiro · abriu {abertas.length}</span></h2>
            {!abertas.length ? <p className="small muted" style={{ margin: 0 }}>Ainda não abriu nenhuma wiki com a conta.</p> : (
              <table className="tabela"><thead><tr><th>Página</th><th>Progresso</th><th>Situação</th><th>Tempo</th><th>Última leitura</th></tr></thead>
                <tbody>{abertas.map(({ p, l }) => { const s = situacao(l, p, ordemDe(p)); return <tr key={p.slug}><td><Link href={`/equipe/leitura?pagina=${p.slug}`}>{p.name}</Link></td><td>{s.pct}%</td><td>{s.texto}</td><td>{min(l.segundos)}</td><td>{data(l.atualizado_em)}</td></tr>; })}</tbody></table>
            )}
          </section>
        );
      })()}

      {!pagina && !membro && (
        <section className="card">
          <h2 style={{ fontSize: 16, marginTop: 0 }}>Resumo por membro</h2>
          <table className="tabela"><thead><tr><th>Membro</th><th>Cargo</th><th>Lidas inteiras</th><th>Abertas</th><th>Última leitura</th></tr></thead>
            <tbody>{membros.map((m) => {
              const ls = (leituras || []).filter((l) => l.perfil === m.id && w.bySlug[l.slug]);
              const ult = ls.reduce((a, l) => (!a || l.atualizado_em > a ? l.atualizado_em : a), null);
              return <tr key={m.id}><td><Link href={`/equipe/leitura?membro=${m.id}`}>{m.nome}</Link></td><td>{CARGOS[m.cargo]}</td><td>{ls.filter((l) => progressoDe(l) >= 100 && l.versao === w.bySlug[l.slug].versao).length} / {w.pages.length}</td><td>{ls.length}</td><td>{data(ult)}</td></tr>;
            })}</tbody></table>
        </section>
      )}
    </div>
  );
}
