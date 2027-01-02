'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { testeHora, testeComoMembro, zerarMeuProgresso } from '../../app/acoes/mundo';

const TURNOS = { madrugada: 'Madrugada', manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' };
// hoje (em Brasília) numa certa hora
const hojeAs = (h) => {
  const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return `${d}T${String(h).padStart(2, '0')}:00:00-03:00`;
};
// valor do campo de data e hora, em Brasília
const paraCampo = (iso) => {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(iso));
  const v = (t) => p.find((x) => x.type === t)?.value;
  return `${v('year')}-${v('month')}-${v('day')}T${v('hour') === '24' ? '00' : v('hour')}:${v('minute')}`;
};

// Painel de teste do Mundo (só Narrador e editores): muda só a própria visão, e nada aqui conta como progresso de verdade
export default function PainelTeste({ relogio }) {
  const router = useRouter();
  const [pend, iniciar] = useTransition();
  const [campo, setCampo] = useState(paraCampo(relogio.iso));
  const [zerar, setZerar] = useState(false);
  const [msg, setMsg] = useState(null);
  const fazer = (fn, ok) => iniciar(async () => { setMsg(null); const r = await fn(); if (r?.erro) setMsg({ erro: r.erro }); else { if (ok) setMsg({ ok }); router.refresh(); } });
  const hora = `${relogio.dia}, ${relogio.data}, ${String(relogio.hora).padStart(2, '0')}:${String(relogio.minuto).padStart(2, '0')}`;
  return (
    <details className={`mundo-teste ${relogio.teste || relogio.comoMembro ? 'ligado' : ''}`}>
      <summary>
        🧪 Painel de teste · <b>{TURNOS[relogio.turno]}</b> <span className="small muted">({hora}{relogio.teste ? ', hora de teste' : ', Brasília'})</span>
        {relogio.comoMembro && <span className="chip" style={{ marginLeft: 6 }}>vendo como membro</span>}
      </summary>
      <div className="mundo-teste-corpo">
        <p className="small muted" style={{ marginTop: 0 }}>Só você vê o efeito destas opções. Os membros continuam no horário real de Brasília.</p>
        <div className="row" style={{ gap: 6 }}>
          <span className="small"><b>Turno:</b></span>
          {[['madrugada', 2], ['manha', 8], ['tarde', 14], ['noite', 20]].map(([t, h]) => (
            <button key={t} className="btn" aria-pressed={relogio.teste && relogio.turno === t} disabled={pend} onClick={() => { setCampo(paraCampo(hojeAs(h))); fazer(() => testeHora(hojeAs(h))); }}>{TURNOS[t]}</button>
          ))}
        </div>
        <div className="row" style={{ gap: 6, marginTop: 8 }}>
          <label className="small" htmlFor="mundo-hora"><b>Dia e hora (Brasília):</b></label>
          <input id="mundo-hora" className="input" type="datetime-local" value={campo} onChange={(e) => setCampo(e.target.value)} style={{ width: 'auto' }} />
          <button className="btn" disabled={pend || !campo} onClick={() => fazer(() => testeHora(`${campo}:00-03:00`))}>Aplicar</button>
          {relogio.teste && <button className="btn" disabled={pend} onClick={() => { setCampo(paraCampo(new Date().toISOString())); fazer(() => testeHora(null)); }}>Voltar à hora real</button>}
        </div>
        <label className="check small" style={{ marginTop: 8 }}>
          <input type="checkbox" checked={relogio.comoMembro} disabled={pend} onChange={(e) => fazer(() => testeComoMembro(e.target.checked))} /> Ver como membro (esconder os rascunhos)
        </label>
        <div style={{ marginTop: 8 }}>
          {!zerar ? <button className="btn" onClick={() => setZerar(true)}>Zerar meu progresso</button> : (
            <span className="row" style={{ gap: 6 }}>
              <span className="small">Apagar os lugares visitados, o que você examinou, as conversas e o seu Diário (de todos os personagens), para testar do começo?</span>
              <button className="btn perigo" disabled={pend} onClick={() => { setZerar(false); fazer(zerarMeuProgresso, 'Seu progresso no Mundo foi zerado.'); }}>Zerar</button>
              <button className="btn" onClick={() => setZerar(false)}>Cancelar</button>
            </span>
          )}
        </div>
        <p className="small muted" style={{ marginBottom: 0 }}>Para andar como um protagonista, use <b>Andando como</b>, logo abaixo do título. A Equipe pode escolher qualquer protagonista, para testar as falas de cada um.</p>
        {msg?.erro && <div className="msg erro" style={{ marginTop: 8 }}>{msg.erro}</div>}
        {msg?.ok && <div className="msg ok" style={{ marginTop: 8 }}>{msg.ok}</div>}
      </div>
    </details>
  );
}
