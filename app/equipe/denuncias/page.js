import Link from 'next/link';
import { clienteServidor } from '../../../lib/supabase/server';
import DenunciaItem from '../../../components/DenunciaItem';

export const metadata = { title: 'Denúncias · Equipe' };

export default async function Denuncias({ searchParams }) {
  const { ver = 'aberta' } = await searchParams;
  const sb = await clienteServidor();
  let q = sb.from('denuncias').select('*').order('criada_em', { ascending: false }).limit(200);
  if (ver !== 'todas') q = q.eq('status', ver);
  const [{ data, error }, { data: perfis }, { data: silenciados }] = await Promise.all([q, sb.from('perfis').select('id, nome'), sb.from('moderacao').select('perfil, silenciado_ate, motivo').gt('silenciado_ate', new Date().toISOString())]);
  if (error) return <div className="msg erro">{/denuncias/.test(error.message) ? 'Falta rodar o chat-2.sql no Supabase.' : error.message}</div>;
  const nomes = Object.fromEntries((perfis || []).map((p) => [p.id, p.nome]));
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div className="row" style={{ gap: 6 }}>
        {[['aberta', 'Abertas'], ['resolvida', 'Resolvidas'], ['descartada', 'Descartadas'], ['todas', 'Todas']].map(([k, t]) => <Link key={k} className={`btn ${ver === k ? 'on' : ''}`} href={`/equipe/denuncias?ver=${k}`}>{t}</Link>)}
      </div>
      {silenciados?.length > 0 && (
        <div className="card small">🔇 <b>Silenciados agora:</b> {silenciados.map((s) => `${nomes[s.perfil] || 'membro'} (até ${new Date(s.silenciado_ate).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })})`).join(' · ')}</div>
      )}
      {!data?.length && <div className="card small muted">Nenhuma denúncia {ver === 'aberta' ? 'aberta' : 'aqui'}. 🎉</div>}
      {data?.map((d) => <DenunciaItem key={d.id} d={d} nomes={nomes} />)}
    </div>
  );
}
