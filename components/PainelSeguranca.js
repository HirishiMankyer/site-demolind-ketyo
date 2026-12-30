'use client';
import { useState, useTransition } from 'react';
import { mudarSeguranca, criarConvite, desativarConvite, bloquearEmail } from '../app/acoes/seguranca';

const quando = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
const MODOS = [
  ['normal', '🟢 Normal', 'Tudo funcionando como sempre.'],
  ['escrita_trancada', '🟠 Escrita trancada', 'Só a equipe escreve no Chat, nos comentários, no SC das sessões e nas sugestões de enquete. As sessões (cena, SP, privadas) continuam.'],
  ['so_equipe', '🔴 Site só para a equipe', 'Todos os outros veem "o site está só para a equipe agora" e não conseguem ler nem escrever nada.']
];

export function Emergencia({ cfg }) {
  const [c, setC] = useState(cfg);
  const [pend, start] = useTransition();
  const [msg, setMsg] = useState(null);
  const mudar = (campos, pergunta) => {
    if (pergunta && !confirm(pergunta)) return;
    start(async () => { const r = await mudarSeguranca(campos); setMsg(r); if (r?.ok) setC((x) => ({ ...x, ...campos })); });
  };
  return (
    <section className="card seg-card">
      <h2>🚨 Modo de emergência</h2>
      <div className="seg-modos">
        {MODOS.map(([k, t, d]) => (
          <button key={k} type="button" className={`seg-modo ${c.modo === k ? 'on' : ''} ${k}`} disabled={pend} aria-pressed={c.modo === k}
            onClick={() => c.modo !== k && mudar({ modo: k }, k === 'normal' ? null : `Ligar "${t.slice(3)}"? Vale na hora para todos.`)}>
            <b>{t}</b><span className="small">{d}</span>
          </button>
        ))}
      </div>
      <h3>Cadastro</h3>
      <label className="check"><input type="checkbox" checked={c.cadastro_aberto} disabled={pend} onChange={(e) => mudar({ cadastro_aberto: e.target.checked }, e.target.checked ? null : 'Fechar os cadastros? Só quem tiver um código de convite vai conseguir criar conta.')} /> Cadastros abertos <span className="small muted">(fechado: só com código de convite)</span></label>
      <label className="check"><input type="checkbox" checked={c.aprovar_novos} disabled={pend} onChange={(e) => mudar({ aprovar_novos: e.target.checked })} /> Contas novas esperam aprovação da equipe <span className="small muted">(quem usa código de convite entra direto)</span></label>
      {msg?.erro && <div className="msg erro">{msg.erro}</div>}
      {c.mudado_em && <p className="small muted" style={{ margin: 0 }}>Última mudança: {quando(c.mudado_em)}</p>}
    </section>
  );
}

export function Convites({ lista, nomes }) {
  const [usos, setUsos] = useState('1'), [dias, setDias] = useState('7'), [nota, setNota] = useState('');
  const [novo, setNovo] = useState(null), [msg, setMsg] = useState(null), [copiado, setCopiado] = useState('');
  const [pend, start] = useTransition();
  const link = (c) => `${location.origin}/cadastrar?convite=${c}`;
  const copiar = async (c) => { try { await navigator.clipboard.writeText(link(c)); setCopiado(c); setTimeout(() => setCopiado(''), 1500); } catch {} };
  const vale = (c) => c.ativo && (!c.expira_em || new Date(c.expira_em) > new Date()) && (!c.usos_max || c.usos < c.usos_max);
  return (
    <section className="card seg-card">
      <h2>🎟 Códigos de convite</h2>
      <p className="small muted">Quem se cadastra com um código entra direto, sem esperar aprovação, mesmo com os cadastros fechados. Mande o link para a pessoa.</p>
      <div className="row" style={{ gap: 6 }}>
        <label className="small">Usos <select className="input" value={usos} onChange={(e) => setUsos(e.target.value)} style={{ width: 'auto' }}>{[['1', '1 pessoa'], ['5', '5 pessoas'], ['20', '20 pessoas'], ['0', 'sem limite']].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
        <label className="small">Vale por <select className="input" value={dias} onChange={(e) => setDias(e.target.value)} style={{ width: 'auto' }}>{[['1', '1 dia'], ['7', '7 dias'], ['30', '30 dias'], ['0', 'sempre']].map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
        <input className="input" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={120} placeholder="Para quem (só a equipe vê)" style={{ flex: 1, minWidth: 160 }} />
        <button className="btn primary" disabled={pend} onClick={() => start(async () => { const r = await criarConvite(usos, dias, nota); if (r.ok) { setNovo(r.ok); setNota(''); setMsg(null); } else setMsg(r); })}>Criar código</button>
      </div>
      {novo && <div className="msg ok">Código <b>{novo}</b> criado. <button className="link-btn" onClick={() => copiar(novo)}>{copiado === novo ? 'Link copiado ✓' : 'Copiar o link de cadastro'}</button></div>}
      {msg?.erro && <div className="msg erro">{msg.erro}</div>}
      <div className="seg-lista">
        {lista.map((c) => (
          <div key={c.codigo} className={`row ${vale(c) ? '' : 'muted'}`} style={{ justifyContent: 'space-between' }}>
            <span><b style={{ fontFamily: 'monospace' }}>{c.codigo}</b> <span className="small muted">· {c.usos}{c.usos_max ? `/${c.usos_max}` : ''} usos{c.expira_em ? ` · até ${quando(c.expira_em)}` : ''}{c.nota ? ` · ${c.nota}` : ''} · por {nomes[c.criado_por] || '—'}</span></span>
            <span className="row" style={{ gap: 4 }}>
              {vale(c) ? <><button className="btn" onClick={() => copiar(c.codigo)}>{copiado === c.codigo ? 'Copiado ✓' : 'Copiar link'}</button><button className="btn" disabled={pend} onClick={() => start(async () => { await desativarConvite(c.codigo); })}>Desativar</button></> : <span className="tag oculta">{c.ativo ? 'esgotado ou vencido' : 'desativado'}</span>}
            </span>
          </div>
        ))}
        {!lista.length && <p className="small muted">Nenhum código ainda.</p>}
      </div>
    </section>
  );
}

export function Bloqueios({ lista }) {
  const [x, setX] = useState(''), [motivo, setMotivo] = useState(''), [msg, setMsg] = useState(null);
  const [pend, start] = useTransition();
  return (
    <section className="card seg-card">
      <h2>🚫 E-mails bloqueados</h2>
      <p className="small muted">Um e-mail bloqueado não consegue criar conta. Use <b>@site.com</b> para bloquear um domínio inteiro (por exemplo, sites de e-mail descartável).</p>
      <div className="row" style={{ gap: 6 }}>
        <input className="input" value={x} onChange={(e) => setX(e.target.value)} placeholder="nome@site.com ou @site.com" style={{ flex: 1, minWidth: 180 }} />
        <input className="input" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo" style={{ flex: 1, minWidth: 140 }} />
        <button className="btn danger" disabled={pend || !x.trim()} onClick={() => start(async () => { const r = await bloquearEmail(x, motivo, true); setMsg(r); if (r.ok) { setX(''); setMotivo(''); } })}>Bloquear</button>
      </div>
      {msg?.erro && <div className="msg erro">{msg.erro}</div>}
      <div className="seg-lista">
        {lista.map((b) => (
          <div key={b.padrao} className="row" style={{ justifyContent: 'space-between' }}>
            <span><b>{b.padrao}</b> <span className="small muted">{b.motivo ? `· ${b.motivo} ` : ''}· {quando(b.em)}</span></span>
            <button className="btn" disabled={pend} onClick={() => start(async () => { await bloquearEmail(b.padrao, null, false); })}>Desbloquear</button>
          </div>
        ))}
        {!lista.length && <p className="small muted">Nenhum e-mail bloqueado.</p>}
      </div>
    </section>
  );
}
