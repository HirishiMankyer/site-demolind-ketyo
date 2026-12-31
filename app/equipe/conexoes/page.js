import Link from 'next/link';
import { redirect } from 'next/navigation';
import { clienteServidor } from '../../../lib/supabase/server';
import { getViewer, ehNarrador } from '../../../lib/viewer';
import IconeDispositivo from '../../../components/IconeDispositivo';
import BuscaNaLista from '../../../components/BuscaNaLista';

export const metadata = { title: 'Contas conectadas · Equipe' };
export const dynamic = 'force-dynamic';
const quando = (d) => (d ? new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '');
const ICO = { celular: '📱', computador: '💻' };
const EVENTO = { entrou: 'Entrou na conta', saiu: 'Saiu da conta', saiu_todos: 'Saiu de todos os aparelhos' };
const FILTROS = [['todos', 'Todos'], ['conectados', 'Conectados'], ['sairam', 'Saíram da conta']];

// Só o Narrador: em quantos aparelhos cada membro está com a conta aberta e quando saiu.
export default async function Conexoes({ searchParams }) {
  const sp = await searchParams;
  const v = await getViewer();
  if (!ehNarrador(v)) redirect('/equipe');
  const sb = await clienteServidor();
  const [{ data, error }, { data: eventos }, { data: com2fa }] = await Promise.all([
    sb.rpc('contas_conectadas'),
    sb.from('eventos_conta').select('perfil, evento, dispositivo, em').order('em', { ascending: false }).limit(1500),
    sb.rpc('membros_com_2fa')
  ]);
  const tem2fa = new Set((com2fa || []).map((x) => (typeof x === 'string' ? x : x.membros_com_2fa)));
  const porPerfil = {};
  for (const e of eventos || []) (porPerfil[e.perfil] ||= []).length < 12 && porPerfil[e.perfil].push(e);
  const filtro = FILTROS.some(([k]) => k === sp?.ver) ? sp.ver : 'todos';
  const linhas = (data || []).filter((m) => filtro === 'todos' || (filtro === 'conectados' ? m.sessoes.length > 0 : m.sessoes.length === 0));
  const nCon = (data || []).filter((m) => m.sessoes.length > 0).length;

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <section className="card">
        <h2 style={{ fontSize: 16, marginTop: 0 }}>🔌 Contas conectadas</h2>
        <p className="small muted" style={{ marginTop: 0 }}>Só você vê esta página. Mostra em quantos aparelhos cada membro está com a conta aberta agora e quando saiu da conta (pelo botão Sair ou por "Sair de todos os aparelhos"). Fechar o site ou o app não conta como sair: a conta continua aberta naquele aparelho.</p>
        <div className="row" style={{ gap: 6 }}>
          {FILTROS.map(([k, t]) => <Link key={k} className={`btn ${filtro === k ? 'on' : ''}`} href={`/equipe/conexoes?ver=${k}`}>{t}</Link>)}
          <span className="small muted">{nCon} de {(data || []).length} conectados</span>
        </div>
        <div style={{ marginTop: 10 }}><BuscaNaLista lista="lista-conexoes" placeholder="Buscar membro pelo nome…" /></div>
      </section>
      {error && <div className="msg erro">{/contas_conectadas/.test(error.message) ? 'Rode o conexoes.sql no Supabase para ver esta página.' : error.message}</div>}
      <section id="lista-conexoes" className="card" style={{ padding: 0 }}>
        {linhas.map((m) => {
          const disp = [...new Set(m.sessoes.map((s) => s.dispositivo).filter(Boolean))];
          const ult = m.sessoes[0]?.ultimo;
          return (
            <details key={m.perfil} className="conexao" data-busca={m.nome}>
              <summary>
                <span className="conexao-nome"><Link className="wl" href={`/membros/${m.perfil}`}>{m.nome}</Link> <span className="small muted">· {m.cargo}</span>{tem2fa.has(m.perfil) && <span className="small" title="Verificação em duas etapas ligada"> 🔐</span>}</span>
                {m.sessoes.length > 0 ? (
                  <span className="conexao-estado on">
                    {disp.map((d) => <span key={d} className="conexao-ico"><IconeDispositivo dispositivo={d} /></span>)}
                    Conectado em {m.sessoes.length} {m.sessoes.length === 1 ? 'aparelho' : 'aparelhos'}
                    {ult && <span className="small muted"> · ativo {quando(ult)}</span>}
                  </span>
                ) : (
                  <span className="conexao-estado off">
                    {m.ultima_saida ? <>Saiu da conta {quando(m.ultima_saida)}{m.ultima_saida_disp && ` ${ICO[m.ultima_saida_disp]}`}</> : 'Sem conta aberta em nenhum aparelho'}
                  </span>
                )}
              </summary>
              <div className="conexao-corpo small">
                {m.sessoes.length > 0 && (
                  <>
                    <b>Aparelhos com a conta aberta</b>
                    <ul>{m.sessoes.map((s, i) => <li key={i}>{ICO[s.dispositivo] || '❔'} {s.dispositivo || 'aparelho desconhecido'} · entrou {quando(s.desde)} · último uso {quando(s.ultimo)}</li>)}</ul>
                  </>
                )}
                <b>Entradas e saídas</b>
                {(porPerfil[m.perfil] || []).length
                  ? <ul>{porPerfil[m.perfil].map((e, i) => <li key={i}>{quando(e.em)} · {EVENTO[e.evento]}{e.dispositivo && ` · ${ICO[e.dispositivo]} ${e.dispositivo}`}</li>)}</ul>
                  : <p className="muted" style={{ margin: '4px 0 0' }}>Nada registrado ainda (o registro começa agora).</p>}
              </div>
            </details>
          );
        })}
        {!linhas.length && !error && <p className="small muted" style={{ padding: 14 }}>Ninguém neste filtro.</p>}
      </section>
    </div>
  );
}
