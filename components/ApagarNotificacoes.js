'use client';
import { useState, useTransition } from 'react';
import { apagarNotificacoes } from '../app/acoes/avisos';

const OPCOES = [['lidas', 'Apagar as vistas', 'Apagar todas as notificações que você já viu?'],
  ['antigas', 'Apagar as de mais de 7 dias', 'Apagar as notificações com mais de 7 dias, mesmo as que você não viu?'],
  ['todas', 'Apagar tudo', 'Apagar TODAS as suas notificações? Isso não pode ser desfeito.']];

export default function ApagarNotificacoes() {
  const [pend, start] = useTransition();
  const [msg, setMsg] = useState(null);
  return (
    <div className="row" style={{ gap: 6 }}>
      {OPCOES.map(([k, t, p]) => (
        <button key={k} className={`btn ${k === 'todas' ? 'danger' : ''}`} disabled={pend} onClick={() => confirm(p) && start(async () => setMsg(await apagarNotificacoes(k)))}>🗑 {t}</button>
      ))}
      {msg?.ok && <span className="msg ok">{msg.ok}</span>}{msg?.erro && <span className="msg erro">{msg.erro}</span>}
    </div>
  );
}
