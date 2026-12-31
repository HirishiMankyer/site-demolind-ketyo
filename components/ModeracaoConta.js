'use client';
import { useState, useTransition } from 'react';
import { situacaoDe } from '../lib/contas';
import { aprovarConta, recusarConta, suspenderConta, banirConta, reativarConta } from '../app/acoes/seguranca';

const quando = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });


// Aprovar / recusar quem está esperando
export function Pendente({ m, narrador }) {
  const [pend, start] = useTransition();
  const [msg, setMsg] = useState(null);
  const faz = (fn) => start(async () => setMsg(await fn()));
  return (
    <div className="row" style={{ gap: 6 }}>
      <button className="btn primary" disabled={pend} onClick={() => faz(() => aprovarConta(m.id))}>✅ Aprovar</button>
      <button className="btn" disabled={pend} onClick={() => { if (confirm(`Recusar o cadastro de ${m.nome}? A conta é apagada.`)) faz(() => recusarConta(m.id, false)); }}>Recusar</button>
      {narrador && <button className="btn danger" disabled={pend} onClick={() => { if (confirm(`Recusar ${m.nome} e bloquear este e-mail para sempre?`)) faz(() => recusarConta(m.id, true)); }}>Recusar e bloquear e-mail</button>}
      {msg?.erro && <span className="small" style={{ color: '#dc2626' }}>{msg.erro}</span>}
      {msg?.ok && <span className="small muted">{msg.ok}</span>}
    </div>
  );
}

// Situação da conta e o que a equipe pode fazer com ela
export default function ModeracaoConta({ m, conta, narrador, euMesmo, podeMexer }) {
  const [pend, start] = useTransition();
  const [msg, setMsg] = useState(null);
  const [motivo, setMotivo] = useState('');
  const sit = situacaoDe(conta);
  const faz = (fn) => start(async () => setMsg(await fn()));
  if (m.cargo === 'narrador' || euMesmo) return null;
  return (
    <div className="card moderacao-conta">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <b>Conta</b>
        <span className={`tag ${sit === 'ativo' ? 'cargo' : 'oculta'}`}>{{ ativo: 'Ativa', pendente: 'Esperando aprovação', suspenso: 'Suspensa', banido: 'Banida' }[sit]}</span>
      </div>
      {sit === 'suspenso' && conta?.ate && <p className="small" style={{ margin: '6px 0 0' }}>Suspensa até {quando(conta.ate)}.</p>}
      {conta?.motivo && sit !== 'ativo' && <p className="small muted" style={{ margin: '4px 0 0' }}>Motivo: {conta.motivo}</p>}
      {conta?.convite && <p className="small muted" style={{ margin: '4px 0 0' }}>Entrou com o convite {conta.convite}.</p>}
      {!podeMexer ? <p className="small muted" style={{ margin: '6px 0 0' }}>Só o Narrador mexe na conta de um editor.</p> : sit === 'pendente' ? <div style={{ marginTop: 8 }}><Pendente m={m} narrador={narrador} /></div> : (
        <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
          {sit !== 'ativo' ? (
            (sit !== 'banido' || narrador) && <div><button className="btn primary" disabled={pend} onClick={() => faz(() => reativarConta(m.id))}>Reativar a conta</button></div>
          ) : (
            <>
              <input className="input" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} placeholder="Motivo (a pessoa vê)" />
              <div className="row" style={{ gap: 6 }}>
                <span className="small muted">Suspender por</span>
                {[[24, '1 dia'], [72, '3 dias'], [168, '7 dias'], [720, '30 dias']].map(([h, t]) => <button key={h} className="btn" disabled={pend} onClick={() => { if (confirm(`Suspender ${m.nome} por ${t}? Ele sai do site na hora.`)) faz(() => suspenderConta(m.id, h, motivo)); }}>{t}</button>)}
              </div>
              {narrador && <div className="row" style={{ gap: 6 }}>
                <button className="btn danger" disabled={pend} onClick={() => { if (confirm(`Banir ${m.nome}? Ele sai do site e não entra mais.`)) faz(() => banirConta(m.id, motivo, false)); }}>🚫 Banir</button>
                <button className="btn danger" disabled={pend} onClick={() => { if (confirm(`Banir ${m.nome} e bloquear o e-mail dele (não consegue criar outra conta com ele)?`)) faz(() => banirConta(m.id, motivo, true)); }}>Banir e bloquear e-mail</button>
              </div>}
            </>
          )}
          <p className="small muted" style={{ margin: 0 }}>Suspender e banir tiram a pessoa do site na hora. Para só impedir de escrever, use Silenciar.</p>
        </div>
      )}
      {msg?.erro && <div className="msg erro" style={{ marginTop: 6 }}>{msg.erro}</div>}
      {msg?.ok && <div className="msg ok" style={{ marginTop: 6 }}>{msg.ok}</div>}
    </div>
  );
}
