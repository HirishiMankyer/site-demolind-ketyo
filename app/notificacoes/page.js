import Link from 'next/link';
import { redirect } from 'next/navigation';
import FormAcao from '../../components/FormAcao';
import PushAparelho from '../../components/PushAparelho';
import MarcarTodas from '../../components/MarcarTodas';
import { salvarAvisos } from '../acoes/avisos';
import { getViewer } from '../../lib/viewer';
import { clienteServidor } from '../../lib/supabase/server';
import { TIPOS_AVISO } from '../../lib/avisos';

export const metadata = { title: 'Notificações' };
const data = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });

export default async function Notificacoes() {
  const v = await getViewer();
  if (!v) redirect('/entrar?para=/notificacoes');
  const sb = await clienteServidor();
  const { data: lista } = await sb.from('notificacoes').select('*').neq('tipo', 'acao_sessao').order('criada_em', { ascending: false }).limit(100);
  const prefs = v.perfil.avisos || {};
  const novas = (lista || []).filter((n) => !n.lida).length;
  return (
    <div className="wrap" style={{ maxWidth: 820 }}>
      <h1 style={{ fontSize: 26, margin: '0 0 16px' }}>Notificações</h1>
      <section className="card" style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 16, marginTop: 0 }}>No celular e no computador</h2>
        <PushAparelho />
        <p className="small muted" style={{ marginBottom: 0 }}>No celular, instale o app para receber os avisos: <Link className="wl" href="/app">como instalar no Android e no iPhone</Link>.</p>
      </section>
      <section className="card" style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 16, marginTop: 0 }}>Quais avisos receber</h2>
        <FormAcao acao={salvarAvisos} botao="Salvar preferências">
          {TIPOS_AVISO.map(([k, t, padrao]) => <label key={k} className="check"><input type="checkbox" name={k} defaultChecked={k in prefs ? prefs[k] !== false : padrao !== false} /> {t}</label>)}
        </FormAcao>
      </section>
      <section className="card">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <h2 style={{ fontSize: 16, margin: 0 }}>Recentes {novas > 0 && <span className="tag cargo">{novas} novas</span>}</h2>
          {novas > 0 && <MarcarTodas />}
        </div>
        {!lista?.length && <p className="small muted" style={{ margin: 0 }}>Nenhuma notificação ainda.</p>}
        <div>{lista?.map((n) => (
          <Link key={n.id} href={n.link || '/notificacoes'} className={`aviso ${n.lida ? '' : 'nova'}`}>
            <div className="t">{n.titulo}</div>
            {n.texto && <div className="d">{n.texto}</div>}
            <div className="d">{data(n.criada_em)}</div>
          </Link>
        ))}</div>
      </section>
    </div>
  );
}
