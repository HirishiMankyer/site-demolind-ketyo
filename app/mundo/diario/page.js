import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getViewer, ehEquipe } from '../../../lib/viewer';
import { clienteServidor } from '../../../lib/supabase/server';
import { carregarMundo, comoMundo } from '../../../lib/mundo';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Diário · Mundo' };

const data = (iso) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

// Diário do Mundo: o que a pessoa descobriu, separado por personagem (visitante e cada protagonista)
export default async function Diario({ searchParams }) {
  const v = await getViewer();
  if (!v) redirect('/entrar?para=/mundo/diario');
  const equipe = ehEquipe(v);
  const sb = await clienteServidor();
  const sp = await searchParams;
  const [como, m, d, pr] = await Promise.all([
    comoMundo(sb, v, equipe),
    carregarMundo(sb),
    sb.from('mundo_diario').select('*').eq('perfil', v.id).order('criado_em', { ascending: false }),
    sb.from('mundo_progresso').select('como, tipo, alvo').eq('perfil', v.id)
  ]);
  if (d.error) return <div className="wrap"><div className="msg erro">{/mundo_diario/.test(d.error.message) ? 'Falta rodar o mundo-condicoes.sql no Supabase.' : d.error.message}</div></div>;
  const entradas = d.data || [];
  const prog = pr.data || [];
  // abas: visitante, os protagonistas da pessoa e os que têm algo anotado (testes da Equipe)
  const usados = new Set([...entradas.map((e) => e.como), ...prog.map((p) => p.como)]);
  const abas = [{ id: 0, nome: 'Visitante' }, ...como.opcoes.filter((p) => p.meu || usados.has(p.id))];
  const pedido = sp?.p != null ? Number(sp.p) : como.como;
  const aba = abas.find((a) => a.id === pedido) || abas[0];
  const minhas = entradas.filter((e) => e.como === aba.id);
  const meuProg = prog.filter((p) => p.como === aba.id);
  const conta = (t) => meuProg.filter((p) => p.tipo === t).length;
  const lugares = m.locais?.length || 0;
  const nomeLocal = (id) => (id != null ? m.byId?.[id]?.nome : null);
  // agrupa por lugar, na ordem da descoberta mais recente
  const grupos = [];
  for (const e of minhas) {
    let g = grupos.find((x) => x.local === e.local);
    if (!g) { g = { local: e.local, itens: [] }; grupos.push(g); }
    g.itens.push(e);
  }
  return (
    <div className="wrap mundo">
      <nav className="mundo-trilha"><Link href="/mundo">Mundo</Link> › <b>Diário</b></nav>
      <header className="mundo-cab">
        <h1>📔 Diário</h1>
        <Link className="btn" href="/mundo">↩ Voltar ao Mundo</Link>
      </header>
      <p className="small muted">O que você descobriu andando pelo Mundo. Cada personagem tem o próprio Diário: o que um protagonista descobre não aparece no Diário de outro.</p>
      {abas.length > 1 && (
        <div className="mundo-diario-abas" role="tablist">
          {abas.map((a) => (
            <Link key={a.id} role="tab" aria-selected={a.id === aba.id} className={`btn ${a.id === aba.id ? 'ativo' : ''}`} href={`/mundo/diario?p=${a.id}`}>
              {a.id === 0 ? '🚶 Visitante' : `🎭 ${a.nome}`}{a.id !== 0 && !a.meu ? ' (teste)' : ''}
            </Link>
          ))}
        </div>
      )}
      <div className="mundo-progresso">
        <div><b>{Math.min(conta('local'), lugares)}</b><span> de {lugares} lugares visitados</span></div>
        <div><b>{conta('objeto')}</b><span> coisas examinadas</span></div>
        <div><b>{conta('npc')}</b><span> pessoas com quem falou</span></div>
        <div><b>{minhas.length}</b><span> anotações</span></div>
      </div>
      {!grupos.length && <p className="muted">Nada anotado ainda{aba.id ? ` como ${aba.nome}` : ''}. Examine as coisas e converse com as pessoas do Mundo.</p>}
      {grupos.map((g) => (
        <section key={g.local ?? 'x'} className="mundo-diario-grupo">
          <h2>{g.local != null && nomeLocal(g.local) ? <Link href={`/mundo/${g.local}`}>{nomeLocal(g.local)}</Link> : 'Lugar que não existe mais'}</h2>
          <ol className="mundo-diario">
            {g.itens.map((e) => (
              <li key={e.id} className={`mundo-diario-item ${e.tipo}`}>
                <div className="mundo-diario-cab">
                  <b>{e.tipo === 'fala' ? '💬 ' : '🔍 '}{e.titulo}</b>
                  <span className="small muted">{data(e.criado_em)}</span>
                </div>
                {e.texto.split(/\n{2,}/).map((t, i) => <p key={i}>{t}</p>)}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
