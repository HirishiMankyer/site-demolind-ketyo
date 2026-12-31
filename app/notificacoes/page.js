import Link from 'next/link';
import { redirect } from 'next/navigation';
import FormAcao from '../../components/FormAcao';
import PushAparelho from '../../components/PushAparelho';
import MarcarTodas from '../../components/MarcarTodas';
import { salvarAvisos } from '../acoes/avisos';
import { getViewer } from '../../lib/viewer';
import { clienteServidor } from '../../lib/supabase/server';
import { GRUPOS_AVISO, tiposDoMembro, salasDoMembro, soNoSino, CANAIS_AVISO, MINUTOS_LEMBRETE, EVENTOS_PAUSA } from '../../lib/avisos';
import { RPGS } from '../../lib/rpgs';
import SonsAvisos from '../../components/SonsAvisos';

export const metadata = { title: 'Notificações' };
const data = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });

export default async function Notificacoes() {
  const v = await getViewer();
  if (!v) redirect('/entrar?para=/notificacoes');
  const sb = await clienteServidor();
  const { data: lista } = await sb.from('notificacoes').select('*').not('tipo', 'in', '(acao_sessao,teste,chat_msg)').order('criada_em', { ascending: false }).limit(100);
  const prefs = v.perfil.avisos || {};
  const narrador = v.perfil.cargo === 'narrador';
  const tipos = tiposDoMembro(v.perfil);
  const liga = (x) => (x.k in prefs ? prefs[x.k] !== false : x.k === 'edicao_pedido' && 'edicao' in prefs ? prefs.edicao !== false : x.padrao !== false);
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
        <p className="small muted" style={{ marginTop: -4 }}>Em cada aviso, escolha onde ele aparece: <b>🔔📱 Sino e aparelho</b> (também toca e chega no celular ou no computador) ou <b>🔔 Só no sino</b> (fica guardado no sino, sem tocar).</p>
        <FormAcao acao={salvarAvisos} botao="Salvar preferências">
          {GRUPOS_AVISO.map(([g, titulo]) => {
            const itens = tipos.filter((x) => x.grupo === g);
            if (!itens.length) return null;
            return (
              <fieldset key={g} className="campo-grupo">
                <legend>{titulo}</legend>
                {itens.map((x) => (
                  <div key={x.k}>
                    <div className="aviso-linha">
                      {x.fixo
                        ? <label className="check"><input type="checkbox" checked disabled readOnly /> {x.t} <span className="small muted">(sempre ligados)</span></label>
                        : <label className="check"><input type="checkbox" name={x.k} defaultChecked={liga(x)} /> {narrador && x.tNarrador ? x.tNarrador : x.t}</label>}
                      {x.k === 'acao_sessao' ? <span className="small muted aviso-onde">📱 Só no aparelho</span> : x.fixo
                        ? <span className="small muted aviso-onde">🔔📱 Sino e aparelho</span>
                        : <select className="input aviso-onde" name={'push_' + x.k} defaultValue={soNoSino(prefs, x.k) ? 'sino' : 'tudo'} aria-label={`Onde avisar: ${x.t}`}>
                            <option value="tudo">🔔📱 Sino e aparelho</option>
                            <option value="sino">🔔 Só no sino</option>
                          </select>}
                    </div>
                    {x.rpgs === 'biblioteca' && (
                      <div style={{ paddingLeft: 26, marginBottom: 6, display: 'grid', gap: 2 }}>
                        <label className="check small"><input type="radio" name="biblioteca_modo" value="todas" defaultChecked={prefs.biblioteca_modo !== 'rpgs'} /> De todos os RPGs</label>
                        <label className="check small"><input type="radio" name="biblioteca_modo" value="rpgs" defaultChecked={prefs.biblioteca_modo === 'rpgs'} /> Só destes (e dos capítulos em que joguei):</label>
                        <div className="row" style={{ gap: 12, paddingLeft: 26 }}>
                          {RPGS.map((r) => <label key={r} className="check small"><input type="checkbox" name="biblioteca_rpgs" value={r} defaultChecked={(prefs.biblioteca_rpgs || []).includes(r)} /> {r === 'Gaiden' ? 'Todos os Gaidens' : r}</label>)}
                        </div>
                        <span className="small muted">Os Gaidens com protagonistas dos RPGs marcados também avisam.</span>
                      </div>
                    )}
                    {x.canais && (
                      <div className="row" style={{ gap: 12, paddingLeft: 26, marginBottom: 4 }}>
                        <span className="small muted">Canais:</span>
                        {CANAIS_AVISO[x.canais].map(([c, n]) => <label key={c} className="check small"><input type="checkbox" name={'canal_' + c} defaultChecked={(prefs.canais || {})[c] !== false} /> {n}</label>)}
                      </div>
                    )}
                    {x.eventos === 'pausa' && (
                      <div className="row" style={{ gap: 12, paddingLeft: 26, marginBottom: 4 }}>
                        <span className="small muted">Avisar quando:</span>
                        {EVENTOS_PAUSA.map(([e, n]) => <label key={e} className="check small"><input type="checkbox" name={'pausa_' + e} defaultChecked={(prefs.pausa || {})[e] !== false} /> {n}</label>)}
                      </div>
                    )}
                    {x.k === 'lembrete_acao' && (
                      <div className="row" style={{ gap: 8, paddingLeft: 26, marginBottom: 4 }}>
                        <span className="small muted">Avisar depois de</span>
                        {MINUTOS_LEMBRETE.map((m) => <label key={m} className="check small"><input type="radio" name="lembrete_min" value={m} defaultChecked={String(prefs.lembrete_min || '2') === String(m)} /> {m} min</label>)}
                        <span className="small muted">(desligado, o balão na cena também não aparece)</span>
                      </div>
                    )}
                  </div>
                ))}
              </fieldset>
            );
          })}
          <fieldset className="campo-grupo">
            <legend>Chat</legend>
            <p className="small muted" style={{ margin: '0 0 6px' }}>O mesmo ajuste do ⚙ dentro do Chat.</p>
            {salasDoMembro(v.perfil).map((x) => (
              <div key={x.k} className="row small aviso-sala">
                <span>{x.t}</span>
                <select className="input" name={'chat_' + x.k} defaultValue={(prefs.chat || {})[x.k] || x.padrao} aria-label={x.t} style={{ width: 'auto', maxWidth: 240 }}>
                  <option value="todas">Todas as mensagens</option>
                  <option value="mencoes">Só quando me citam</option>
                  <option value="nada">Nada</option>
                </select>
              </div>
            ))}
          </fieldset>
          <fieldset className="campo-grupo">
            <legend>Horário silencioso</legend>
            <label className="check"><input type="checkbox" name="silencio_ativo" defaultChecked={!!prefs.silencio?.ativo} /> Não tocar nem vibrar neste horário (os avisos continuam chegando no sino)</label>
            <div className="row small" style={{ gap: 8, paddingLeft: 26 }}>
              das <input className="input" type="time" name="silencio_de" defaultValue={prefs.silencio?.de || '23:00'} style={{ width: 'auto' }} />
              às <input className="input" type="time" name="silencio_ate" defaultValue={prefs.silencio?.ate || '07:00'} style={{ width: 'auto' }} />
              <span className="muted">(horário de Brasília)</span>
            </div>
          </fieldset>
          <fieldset className="campo-grupo">
            <legend>De quais sessões avisar</legend>
            <p className="small muted" style={{ margin: '0 0 6px' }}>Vale para sessões marcadas, lembretes, "sessão ao vivo" e as ações ao vivo.</p>
            <label className="check"><input type="radio" name="sessoes_modo" value="todas" defaultChecked={!prefs.sessoes_modo || prefs.sessoes_modo === 'todas'} /> Todas as sessões</label>
            <label className="check"><input type="radio" name="sessoes_modo" value="rpgs" defaultChecked={prefs.sessoes_modo === 'rpgs'} /> Só destes RPGs (e as que participo):</label>
            <div className="row" style={{ gap: 12, paddingLeft: 26 }}>
              {RPGS.map((r) => <label key={r} className="check small"><input type="checkbox" name="sessoes_rpgs" value={r} defaultChecked={(prefs.sessoes_rpgs || []).includes(r)} /> {r === 'Gaiden' ? 'Todos os Gaidens' : r}</label>)}
            </div>
            <label className="check"><input type="radio" name="sessoes_modo" value="participo" defaultChecked={prefs.sessoes_modo === 'participo'} /> Só as que participo: como protagonista ou que sigo 🔔</label>
            <p className="small muted" style={{ margin: '4px 0 0' }}>Com "só dos RPGs que marquei", os Gaidens com protagonistas desses RPGs também avisam, mesmo sem marcar "Todos os Gaidens".</p>
            <p className="small muted" style={{ margin: '4px 0 0' }}>Para seguir uma sessão, toque em <b>🔔 Seguir</b> na agenda de Sessões. Abrir um capítulo ao vivo para assistir também passa a segui-lo (dá para deixar de seguir no topo do capítulo).</p>
          </fieldset>
        </FormAcao>
      </section>
      <SonsAvisos inicial={prefs.sons || {}} />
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
