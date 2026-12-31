'use client';
import { useState, useTransition } from 'react';
import { tirarDoisFatoresMembro } from '../app/acoes/doisFatores';

// Só o Narrador: desligar o 2FA de quem perdeu o celular
export default function TirarDoisFatores({ m, ativo }) {
  const [msg, setMsg] = useState(null);
  const [pend, iniciar] = useTransition();
  return (
    <div className="card" style={{ marginTop: 12, display: 'grid', gap: 6 }}>
      <b>🔐 Verificação em duas etapas</b>
      <span className="small">{ativo ? 'Ligada nesta conta.' : 'Desligada nesta conta.'}{['narrador', 'editor'].includes(m.cargo) && ' (obrigatória para a equipe)'}</span>
      {ativo && <div><button className="btn" disabled={pend} onClick={() => { if (confirm(`Desligar o 2FA de ${m.nome}? Use só se a pessoa perdeu o celular.`)) iniciar(async () => setMsg(await tirarDoisFatoresMembro(m.id))); }}>Desligar (perdeu o celular)</button></div>}
      {msg?.erro && <div className="msg erro">{msg.erro}</div>}{msg?.ok && <div className="msg ok">{msg.ok}</div>}
    </div>
  );
}
