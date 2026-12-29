import ListaSessoes from '../../components/ListaSessoes';
import { NovaSessao } from '../../components/AgendaForm';
import { sessoes, paraInput } from '../../lib/agenda';
import Link from 'next/link';
import { getViewer, ehNarrador } from '../../lib/viewer';
import { capitulosRecentes, proximosNumeros, jogadoresComProtagonistas } from '../../lib/sessoes';
import { clienteServidor } from '../../lib/supabase/server';
import { rotuloRpg } from '../../lib/rpgs';
import BuscaTextos from '../../components/BuscaTextos';

export const metadata = { title: 'Sessões' };

export default async function Sessoes() {
  const [v, proximas, passadas, recentes, proximos] = await Promise.all([getViewer(), sessoes({ futuras: true }), sessoes({ futuras: false, limite: 8 }), capitulosRecentes(), proximosNumeros()]);
  const jogadores = ehNarrador(v) ? await jogadoresComProtagonistas() : [];
  const ids = [...proximas, ...passadas].map((s) => s.capitulo).filter(Boolean);
  const sb = await clienteServidor();
  const { data: caps } = ids.length ? await sb.from('capitulos').select('id, estado, tipo').in('id', ids) : { data: [] };
  const capitulos = Object.fromEntries((caps || []).map((c) => [c.id, c]));
  const { data: seg } = v ? await sb.from('sessoes_seguidas').select('agenda').not('agenda', 'is', null).eq('ativo', true) : { data: null };
  const seguidas = v ? { eu: v.id, ids: (seg || []).map((x) => x.agenda) } : null;
  const aoVivo = recentes.flatMap((g) => g.lista).filter((c) => c.estado !== 'encerrado');
  const narrador = ehNarrador(v);
  const amanha = new Date(Date.now() + 86400000); amanha.setUTCHours(23, 0, 0, 0); // 20:00 em Brasília
  return (
    <div className="wrap" style={{ maxWidth: 860 }}>
      <h1 style={{ fontSize: 28, margin: '0 0 6px' }}>Sessões</h1>
      <p className="muted small" style={{ marginTop: 0 }}>Agenda das próximas sessões. Quem tem conta recebe lembretes 1 dia antes, 1 hora antes e quando a sessão começa.</p>
      {narrador && <p><Link className="btn primary" href="/sessoes/novo">Novo capítulo ao vivo</Link></p>}
      {v && <div style={{ marginBottom: 20 }}><BuscaTextos modo="sessoes" /></div>}
      {aoVivo.length > 0 && (
        <div style={{ display: 'grid', gap: 10, marginBottom: 20 }}>
          {aoVivo.map((c) => (
            <Link key={c.id} href={`/sessoes/${c.id}`} className="card row" style={{ justifyContent: 'space-between', borderColor: 'var(--accent)' }}>
              <span><span className="tag cargo" style={{ marginLeft: 0 }}>{c.estado === 'pausado' ? 'pausado' : 'ao vivo'}</span> <b>{rotuloRpg(c)} · Capítulo {c.numero}</b>{c.titulo ? ` · ${c.titulo}` : ''}</span>
              <span className="small" style={{ color: 'var(--accent)' }}>Entrar na sessão ›</span>
            </Link>
          ))}
        </div>
      )}
      {narrador && (
        <section className="card" style={{ marginBottom: 20 }}>
          <h2 style={{ fontSize: 16, marginTop: 0 }}>Marcar sessão</h2>
          <NovaSessao padrao={paraInput(amanha)} proximos={proximos} jogadores={jogadores} />
        </section>
      )}
      <h2 className="dk-h1" style={{ background: '#002b80', borderLeftColor: '#001a4d', marginTop: 0 }}>PRÓXIMAS SESSÕES</h2>
      <ListaSessoes lista={proximas} narrador={narrador} proximos={proximos} jogadores={jogadores} capitulos={capitulos} seguidas={seguidas} vazio="Nenhuma sessão marcada por enquanto." />
      {recentes.length > 0 && (
        <>
          <h2 className="dk-h1" style={{ background: '#3d5c5c', borderLeftColor: '#00384d' }}>CAPÍTULOS RECENTES</h2>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
            {recentes.map((g) => (
              <div key={g.rpg} className="card">
                <b>{g.rpg}</b>
                <div className="small" style={{ marginTop: 6, display: 'grid', gap: 4 }}>
                  {g.lista.map((c) => <Link key={c.id} className="wl" href={c.tipo === 'narracao' ? `/biblioteca/${c.id}` : `/sessoes/${c.id}`} style={{ width: 'fit-content' }}>Capítulo {c.numero}{c.titulo ? ` · ${c.titulo}` : ''}{c.estado !== 'encerrado' ? ' (ao vivo)' : ''}</Link>)}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {passadas.length > 0 && (
        <>
          <h2 className="dk-h1" style={{ background: '#4d4d4d', borderLeftColor: '#262626' }}>AGENDA: SESSÕES ANTERIORES</h2>
          <ListaSessoes lista={passadas} narrador={false} vazio="" />
        </>
      )}
    </div>
  );
}
