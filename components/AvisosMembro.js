'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { darAviso, analisarAviso, anularAviso } from '../app/acoes/avisosMembro';
import { suspenderConta, banirConta } from '../app/acoes/seguranca';

const quando = (d) => (d ? new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '');
const ESTADO = { pendente: '⏳ Para analisar', valido: '⚠ Aviso válido', recusado: '✖ Não valeu', anulado: '↩ Retirado' };

// marca o termo no trecho da mensagem
function Trecho({ texto, termo }) {
  if (!texto) return null;
  // aceita pontos, espaços e traços entre as letras do termo (como o filtro)
  const letras = [...String(termo || '').replace(/[^\p{L}\p{N}]/gu, '')].map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const m = letras.length ? texto.match(new RegExp(letras.join('[\\s._\\-*]*'), 'i')) : null;
  if (!m) return <div className="aviso-trecho">{texto}</div>;
  const i = m.index;
  return <div className="aviso-trecho">{texto.slice(0, i)}<mark>{m[0]}</mark>{texto.slice(i + m[0].length)}</div>;
}

// Com 3 Avisos ativos: a equipe decide entre suspender ou banir
export function Punir({ perfil, nome, ativos, narrador }) {
  const [horas, setHoras] = useState('168');
  const [msg, setMsg] = useState(null);
  const [pend, iniciar] = useTransition();
  if (ativos < 3) return null;
  const motivo = `${ativos} Avisos ativos`;
  return (
    <div className="msg erro" style={{ display: 'grid', gap: 6 }}>
      <b>🚫 {nome} tem {ativos} Avisos ativos. Pelas regras, a conta é suspensa ou banida.</b>
      <div className="row" style={{ gap: 6 }}>
        <select className="input" style={{ width: 'auto' }} value={horas} onChange={(e) => setHoras(e.target.value)} aria-label="Tempo da suspensão">
          {[['24', '1 dia'], ['72', '3 dias'], ['168', '7 dias'], ['336', '14 dias'], ['720', '30 dias']].map(([h, t]) => <option key={h} value={h}>{t}</option>)}
        </select>
        <button className="btn" disabled={pend} onClick={() => iniciar(async () => setMsg(await suspenderConta(perfil, horas, motivo)))}>Suspender</button>
        {narrador && <button className="btn danger" disabled={pend} onClick={() => { if (confirm(`Banir ${nome} para sempre?`)) iniciar(async () => setMsg(await banirConta(perfil, motivo, false))); }}>Banir</button>}
        {!narrador && <span className="small">Só o Narrador bane; você pode suspender.</span>}
      </div>
      {msg?.erro && <span className="small">{msg.erro}</span>}{msg?.ok && <span className="small">{msg.ok}</span>}
    </div>
  );
}

// Um registro (do filtro ou dado pela equipe), com as ações
export function CartaoAviso({ a, nome, narrador, podeMexer = true }) {
  const [qtd, setQtd] = useState('1');
  const [motivo, setMotivo] = useState(a.motivo || '');
  const [res, setRes] = useState(null);
  const [pend, iniciar] = useTransition();
  const router = useRouter();
  const faz = (fn) => iniciar(async () => { const r = await fn(); setRes(r); if (r?.ok) router.refresh(); });
  return (
    <div className={`aviso-membro ${a.estado}`}>
      <div className="row" style={{ justifyContent: 'space-between', gap: 6 }}>
        <span><b>{nome}</b> <span className="small muted">· {a.origem === 'filtro' ? `🛡 filtro${a.onde ? ' · ' + a.onde : ''}` : '👤 equipe'} · {quando(a.criado_em)}</span></span>
        <span className="small">{ESTADO[a.estado]}{a.estado === 'valido' && ` · ${a.quantidade} ${a.quantidade === 1 ? 'Aviso' : 'Avisos'} · até ${quando(a.valido_ate)}`}</span>
      </div>
      {a.termo && <div className="small" style={{ marginTop: 4 }}>Termo: <b>{a.termo}</b>{a.link && <> · <a className="wl" href={a.link}>onde foi</a></>}</div>}
      <Trecho texto={a.trecho} termo={a.termo} />
      {a.estado !== 'pendente' && a.motivo && <div className="small muted">Motivo: {a.motivo}</div>}
      {podeMexer && a.estado === 'pendente' && (
        <div style={{ display: 'grid', gap: 6, marginTop: 6 }}>
          <input className="input" value={motivo} maxLength={400} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo (a pessoa vê)" />
          <div className="row" style={{ gap: 6 }}>
            <span className="small">Vale</span>
            <select className="input" style={{ width: 'auto' }} value={qtd} onChange={(e) => setQtd(e.target.value)} aria-label="Quantos Avisos">{['1', '2', '3'].map((n) => <option key={n} value={n}>{n} {n === '1' ? 'Aviso' : 'Avisos'}</option>)}</select>
            <button className="btn primary" disabled={pend} onClick={() => faz(() => analisarAviso(a.id, true, qtd, motivo))}>✔ Vale</button>
            <button className="btn" disabled={pend} onClick={() => faz(() => analisarAviso(a.id, false))}>✖ Não vale</button>
          </div>
        </div>
      )}
      {podeMexer && a.estado === 'valido' && <div style={{ marginTop: 6 }}><button className="link-btn" disabled={pend} onClick={() => { if (confirm('Retirar este Aviso? A pessoa é avisada.')) faz(() => anularAviso(a.id)); }}>Retirar este Aviso</button></div>}
      {res?.erro && <div className="msg erro" style={{ marginTop: 6 }}>{res.erro}</div>}
      {res?.ok && res.ativos >= 3 && <div style={{ marginTop: 6 }}><Punir perfil={a.perfil} nome={nome} ativos={res.ativos} narrador={narrador} /></div>}
    </div>
  );
}

// No painel do membro: Avisos ativos, histórico e "dar Aviso"
export default function AvisosMembro({ m, avisos, ativos, narrador, podeMexer }) {
  const [qtd, setQtd] = useState('1');
  const [motivo, setMotivo] = useState('');
  const [res, setRes] = useState(null);
  const [pend, iniciar] = useTransition();
  const router = useRouter();
  if (m.cargo === 'narrador') return null;
  return (
    <div className="card" style={{ marginTop: 12, display: 'grid', gap: 8 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}><b>⚠ Avisos</b><span className={`tag ${ativos >= 3 ? 'oculta' : 'cargo'}`}>{ativos} de 3 ativos</span></div>
      <Punir perfil={m.id} nome={m.nome} ativos={res?.ativos ?? ativos} narrador={narrador} />
      {podeMexer ? (
        <div className="row" style={{ gap: 6 }}>
          <input className="input" style={{ flex: '1 1 240px' }} value={motivo} maxLength={400} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo do Aviso (a pessoa vê)" />
          <select className="input" style={{ width: 'auto' }} value={qtd} onChange={(e) => setQtd(e.target.value)} aria-label="Quantos Avisos">{['1', '2', '3'].map((n) => <option key={n} value={n}>{n} {n === '1' ? 'Aviso' : 'Avisos'}</option>)}</select>
          <button className="btn" disabled={pend || !motivo.trim()} onClick={() => iniciar(async () => { const r = await darAviso(m.id, qtd, motivo); setRes(r); if (r?.ok) { setMotivo(''); router.refresh(); } })}>Dar Aviso</button>
        </div>
      ) : <p className="small muted" style={{ margin: 0 }}>Só o Narrador dá Avisos a um editor.</p>}
      {res?.erro && <div className="msg erro">{res.erro}</div>}
      {avisos.map((a) => <CartaoAviso key={a.id} a={a} nome={m.nome} narrador={narrador} podeMexer={podeMexer} />)}
      {!avisos.length && <p className="small muted" style={{ margin: 0 }}>Nenhum Aviso nem registro do filtro.</p>}
    </div>
  );
}
