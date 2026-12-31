import Link from 'next/link';
import { clienteServidor } from '../../../lib/supabase/server';
import { getViewer, ehNarrador } from '../../../lib/viewer';
import { CartaoAviso, Punir } from '../../../components/AvisosMembro';

export const metadata = { title: 'Avisos e filtro · Equipe' };
export const dynamic = 'force-dynamic';
const ABAS = [['pendente', '⏳ Para analisar'], ['valido', '⚠ Avisos válidos'], ['todos', 'Tudo']];

export default async function EquipeAvisos({ searchParams }) {
  const sp = await searchParams;
  const v = await getViewer();
  const narrador = ehNarrador(v);
  const sb = await clienteServidor();
  const aba = ABAS.some(([k]) => k === sp?.ver) ? sp.ver : (sp?.membro ? 'todos' : 'pendente');
  let q = sb.from('avisos_membro').select('*').order('criado_em', { ascending: false }).limit(300);
  if (aba !== 'todos') q = q.eq('estado', aba);
  if (sp?.membro) q = q.eq('perfil', sp.membro);
  const [{ data, error }, { data: perfis }, { count: nPend }] = await Promise.all([
    q, sb.from('perfis').select('id, nome, cargo'),
    sb.from('avisos_membro').select('id', { count: 'exact', head: true }).eq('estado', 'pendente')
  ]);
  const porId = Object.fromEntries((perfis || []).map((p) => [p.id, p]));
  // abrir esta página marca como vistos os avisos do filtro no sino
  await sb.from('notificacoes').update({ lida: true }).eq('tipo', 'automod').eq('lida', false).eq('perfil', v.id);
  const membro = sp?.membro ? porId[sp.membro] : null;
  let ativos = 0;
  if (membro) { const { data: n } = await sb.rpc('avisos_ativos', { p: membro.id }); ativos = n || 0; }
  const podeMexer = (p) => narrador || (porId[p]?.cargo !== 'editor' && porId[p]?.cargo !== 'narrador');
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <section className="card">
        <h2 style={{ fontSize: 16, marginTop: 0 }}>⚠ Avisos e filtro de palavras</h2>
        <p className="small muted" style={{ marginTop: 0 }}>O filtro barra as mensagens com termos proibidos (Chat, Fórum e comentários) e registra tudo aqui. Cada registro só vira Aviso se a equipe disser que vale. Avisos valem 30 dias e silenciam por 1 hora; com 3 ativos, a conta é suspensa ou banida. As listas de termos ficam no fim da página <Link className="wl" href="/regras">Regras</Link>.</p>
        <div className="row" style={{ gap: 6 }}>
          {ABAS.map(([k, t]) => <Link key={k} className={`btn ${aba === k ? 'on' : ''}`} href={`/equipe/avisos?ver=${k}${membro ? '&membro=' + membro.id : ''}`}>{t}{k === 'pendente' && nPend > 0 && <span className="contador">{nPend}</span>}</Link>)}
          {membro && <Link className="btn" href="/equipe/avisos">✕ Só de {membro.nome}</Link>}
        </div>
      </section>
      {membro && <Punir perfil={membro.id} nome={membro.nome} ativos={ativos} narrador={narrador} />}
      {error && <div className="msg erro">{/avisos_membro/.test(error.message) ? 'Falta rodar o regras-filtro-avisos.sql no Supabase.' : error.message}</div>}
      {(data || []).map((a) => (
        <CartaoAviso key={a.id} a={a} nome={porId[a.perfil]?.nome || 'membro'} narrador={narrador} podeMexer={podeMexer(a.perfil)} />
      ))}
      {!error && !(data || []).length && <p className="small muted">Nada aqui. 🎉</p>}
    </div>
  );
}
