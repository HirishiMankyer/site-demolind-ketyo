'use client';
import { useState, useTransition } from 'react';
import { gerarGuardMembro } from '../app/acoes/seguranca';

// Narrador: gera um código D.K Guard para o membro criar uma senha nova (vale 24 h, uma vez)
export default function GuardMembro({ m }) {
  const [pend, start] = useTransition();
  const [r, setR] = useState(null);
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="card moderacao-conta">
      <b>🛡 D.K Guard</b>
      <p className="small" style={{ margin: '4px 0 8px' }}>Se {m.nome} esqueceu a senha (e não tem e-mail ou perdeu os códigos), gere um código e entregue a ele por fora (Discord, mensagem). Ele usa em "Esqueci a senha › Tenho um código D.K Guard". Vale 24 horas e uma vez só.</p>
      <button className="btn" disabled={pend} onClick={() => { if (confirm(`Gerar um código D.K Guard para ${m.nome}?`)) start(async () => { setCopiado(false); setR(await gerarGuardMembro(m.id)); }); }}>Gerar código D.K Guard</button>
      {r?.ok && (
        <div className="guard-caixa" style={{ marginTop: 8 }}>
          <div className="row" style={{ gap: 8 }}><code style={{ fontSize: 18, fontFamily: 'monospace' }}>{r.ok}</code>
            <button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(r.ok); setCopiado(true); } catch {} }}>{copiado ? 'Copiado ✓' : 'Copiar'}</button></div>
          <p className="small muted" style={{ margin: '6px 0 0' }}>Este código só aparece agora. Não mande no Chat público do site.</p>
        </div>
      )}
      {r?.erro && <div className="msg erro" style={{ marginTop: 6 }}>{r.erro}</div>}
    </div>
  );
}
