import Link from 'next/link';
import { loadWiki } from '../../../lib/wiki';
import { secoesDe } from '../../../lib/secoes';
import { clienteServidor } from '../../../lib/supabase/server';
import { CARGOS } from '../../../lib/viewer';
import { progressoDe } from '../../../lib/leituras';

export const metadata = { title: 'Leitores · Equipe' };
const ORDEM = { jogador: 0, leitor: 1, editor: 2, narrador: 3 };
const tempo = (s) => (!s ? '—' : s < 60 ? `${s} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1).replace('.', ',')} h`);
const nomeCap = (c) => `Cap. ${c.numero}${c.titulo ? ` · ${c.titulo}` : ''}`;

export default async function Leitores() {
  const sb = await clienteServidor();
  const [w, { data: perfis }, { data: leituras }, { data: caps }, lc] = await Promise.all([
    loadWiki('equipe'),
    sb.from('perfis').select('id, nome, cargo'),
    sb.from('leituras').select('*').limit(50000),
    sb.from('capitulos').select('id, rpg, gaiden_de, numero, titulo, versao_atual, encerrado_em').eq('estado', 'encerrado').order('numero'),
    sb.from('capitulo_leituras').select('*').limit(50000)
  ]);
  const semSql = lc.error && /capitulo_leituras/.test(lc.error.message);
  const leiturasCap = lc.data || [];
  const membros = [...(perfis || [])].sort((a, b) => ORDEM[a.cargo] - ORDEM[b.cargo] || a.nome.localeCompare(b.nome, 'pt-BR'));

  // ---------- wikis: mais lidas e onde param ----------
  const porPagina = {};
  for (const l of leituras || []) if (w.bySlug[l.slug]) (porPagina[l.slug] ||= []).push(l);
  const linhas = Object.entries(porPagina).map(([slug, ls]) => {
    const p = w.bySlug[slug];
    const ordem = secoesDe(p.blocks).lista;
    const atuais = ls.filter((l) => l.versao >= p.versao);
    const terminaram = atuais.filter((l) => progressoDe(l) >= 100).length;
    const pararam = {};
    for (const l of atuais) {
      if (progressoDe(l) >= 100) continue;
      const lidas = new Set(l.secoes || []);
      const ate = [...ordem].reverse().find((s) => lidas.has(s.id));
      const chave = ate ? ate.titulo : 'logo no começo';
      pararam[chave] = (pararam[chave] || 0) + 1;
    }
    const onde = Object.entries(pararam).sort((a, b) => b[1] - a[1])[0];
    const media = atuais.length ? Math.round(atuais.reduce((a, l) => a + progressoDe(l), 0) / atuais.length) : 0;
    return { p, leitores: ls.length, terminaram, desatualizados: ls.length - atuais.length, naoTerminaram: atuais.length - terminaram, onde, media, segundos: ls.reduce((a, l) => a + (l.segundos || 0), 0) };
  });
  const maisLidas = [...linhas].sort((a, b) => b.leitores - a.leitores || b.terminaram - a.terminaram).slice(0, 20);
  const paradas = linhas.filter((x) => x.naoTerminaram > 0).sort((a, b) => b.naoTerminaram - a.naoTerminaram || a.media - b.media).slice(0, 20);
  const nuncaAbertas = w.pages.filter((p) => p.estado === 'publicada' && !p.abaDe && !porPagina[p.slug]);

  // ---------- capítulos: quem está em dia ----------
  const grupos = {};
  for (const c of caps || []) (grupos[c.gaiden_de ? `${c.rpg} · Gaiden ${c.gaiden_de}` : c.rpg] ||= []).push(c);
  const lidoCap = Object.fromEntries(leiturasCap.map((l) => [`${l.perfil}|${l.capitulo}`, l]));
  const leitoresCap = membros.filter((m) => m.cargo !== 'narrador');

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <section className="card">
        <h2 style={{ fontSize: 16, marginTop: 0 }}>Capítulos: quem está em dia</h2>
        {semSql ? <div className="msg erro">Falta rodar o leitura-capitulos.sql no Supabase. Até lá, a leitura dos capítulos não é registrada.</div> : (
          <>
            <p className="small muted" style={{ marginTop: 0 }}>Conta como lido o capítulo lido até o fim na Biblioteca. A leitura começou a ser registrada com esta atualização, então os capítulos lidos antes não aparecem.</p>
            {Object.entries(grupos).map(([rpg, lista]) => (
              <div key={rpg} style={{ marginTop: 12, overflowX: 'auto' }}>
                <h3 style={{ fontSize: 14, margin: '0 0 6px' }}>{rpg} <span className="small muted">· {lista.length} capítulo{lista.length === 1 ? '' : 's'}</span></h3>
                <table className="tabela"><thead><tr><th>Membro</th><th>Situação</th><th>Lidos</th><th>Último lido</th><th>Próximo a ler</th><th>Tempo</th></tr></thead>
                  <tbody>{leitoresCap.map((m) => {
                    const ls = lista.map((c) => ({ c, l: lidoCap[`${m.id}|${c.id}`] }));
                    const lidos = ls.filter((x) => x.l?.inteira);
                    const ultimo = [...lidos].pop();
                    const proximo = ls.find((x) => !x.l?.inteira);
                    const andamento = proximo?.l && !proximo.l.inteira ? ` (${proximo.l.progresso}%)` : '';
                    const sit = lidos.length === lista.length ? <span className="chip ok">✓ Em dia</span> : !ls.some((x) => x.l) ? <span className="chip">Não começou</span> : <span className="chip aviso">Faltam {lista.length - lidos.length}</span>;
                    return (
                      <tr key={m.id}>
                        <td><Link className="wl" href={`/membros/${m.id}`}>{m.nome}</Link> <span className="small muted">{CARGOS[m.cargo]}</span></td>
                        <td>{sit}</td>
                        <td>{lidos.length}/{lista.length}</td>
                        <td>{ultimo ? <Link className="wl" href={`/biblioteca/${ultimo.c.id}`}>{nomeCap(ultimo.c)}</Link> : '—'}</td>
                        <td>{proximo ? <><Link className="wl" href={`/biblioteca/${proximo.c.id}`}>{nomeCap(proximo.c)}</Link>{andamento}</> : '—'}</td>
                        <td>{tempo(ls.reduce((a, x) => a + (x.l?.segundos || 0), 0))}</td>
                      </tr>
                    );
                  })}</tbody></table>
              </div>
            ))}
            {!Object.keys(grupos).length && <p className="small muted">Nenhum capítulo na Biblioteca ainda.</p>}
          </>
        )}
      </section>

      <section className="card" style={{ overflowX: 'auto' }}>
        <h2 style={{ fontSize: 16, marginTop: 0 }}>Wikis mais lidas</h2>
        <table className="tabela"><thead><tr><th>Wiki</th><th>Leitores</th><th>Leram inteira</th><th>Progresso médio</th><th>Tempo total</th></tr></thead>
          <tbody>{maisLidas.map((x) => (
            <tr key={x.p.slug}>
              <td><Link className="wl" href={`/equipe/leitura?pagina=${x.p.slug}`}>{x.p.name}</Link></td>
              <td>{x.leitores}</td>
              <td>{x.terminaram}{x.desatualizados ? <span className="small muted"> · {x.desatualizados} {x.desatualizados === 1 ? 'leu' : 'leram'} só uma versão antiga</span> : ''}</td>
              <td>{x.leitores > x.desatualizados ? <><span className="barra-pct" style={{ '--p': `${x.media}%` }} /> {x.media}%</> : '—'}</td>
              <td>{tempo(x.segundos)}</td>
            </tr>
          ))}</tbody></table>
        {!maisLidas.length && <p className="small muted">Ninguém leu uma wiki ainda.</p>}
      </section>

      <section className="card" style={{ overflowX: 'auto' }}>
        <h2 style={{ fontSize: 16, marginTop: 0 }}>Onde os leitores param</h2>
        <p className="small muted" style={{ marginTop: 0 }}>Só a versão atual de cada wiki. "Para depois de" é a última Seção que a pessoa leu antes de sair.</p>
        <table className="tabela"><thead><tr><th>Wiki</th><th>Não terminaram</th><th>Onde mais param</th><th>Progresso médio</th></tr></thead>
          <tbody>{paradas.map((x) => (
            <tr key={x.p.slug}>
              <td><Link className="wl" href={`/equipe/leitura?pagina=${x.p.slug}`}>{x.p.name}</Link></td>
              <td>{x.naoTerminaram} de {x.naoTerminaram + x.terminaram}</td>
              <td>{x.onde ? <>{x.onde[0] === 'logo no começo' ? 'logo no começo' : <>para depois de <b>{x.onde[0]}</b></>} <span className="small muted">({x.onde[1]})</span></> : '—'}</td>
              <td>{x.media}%</td>
            </tr>
          ))}</tbody></table>
        {!paradas.length && <p className="small muted">Quem começou uma wiki terminou de ler.</p>}
        {nuncaAbertas.length > 0 && (
          <details style={{ marginTop: 10 }}>
            <summary className="small" style={{ cursor: 'pointer' }}>{nuncaAbertas.length} wiki{nuncaAbertas.length === 1 ? '' : 's'} publicada{nuncaAbertas.length === 1 ? '' : 's'} que ninguém abriu</summary>
            <p className="small" style={{ marginBottom: 0 }}>{nuncaAbertas.map((p, i) => <span key={p.slug}>{i ? ' · ' : ''}<Link className="wl" href={`/wiki/${p.slug}`}>{p.name}</Link></span>)}</p>
          </details>
        )}
      </section>
    </div>
  );
}
