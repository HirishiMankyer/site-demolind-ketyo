'use client';
import { useEffect, useRef, useState } from 'react';
import { falar } from '../../app/acoes/mundoNpc';

// Conversa com um NPC: retrato (troca de expressão a cada fala), o que ele diz e as respostas para escolher.
// As falas vêm do servidor uma por vez, já filtradas pelas condições de quem está andando.
export default function DialogoNPC({ npc, onFechar, falarFn = falar }) {
  const [estado, setEstado] = useState(null); // resposta do servidor
  const [log, setLog] = useState([]);        // falas anteriores desta conversa
  const [retrato, setRetrato] = useState(null);
  const [erro, setErro] = useState(null);
  const [pend, setPend] = useState(false);
  const [anotado, setAnotado] = useState(false);
  const fim = useRef(null);
  const ir = async (resposta) => {
    setPend(true); setErro(null);
    const r = await falarFn(npc.id, resposta?.id ?? null);
    setPend(false);
    if (r.erro) { setErro(r.erro); return; }
    setLog((l) => [...l, ...(estado?.texto ? [{ quem: npc.nome, texto: estado.texto }] : []), ...(resposta ? [{ quem: 'Você', texto: resposta.texto }] : [])].slice(-12));
    if (r.retrato) setRetrato(r.retrato);
    setAnotado(!!r.diario);
    setEstado(r);
  };
  const recomecar = () => { setLog([]); setEstado(null); ir(null); };
  useEffect(() => { ir(null); }, [npc.id]); // eslint-disable-line
  useEffect(() => { fim.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [estado]);
  const acabou = estado && (estado.fim || !estado.respostas?.length);
  return (
    <div className="mundo-dialogo" role="dialog" aria-label={`Conversa com ${npc.nome}`}>
      <div className="mundo-dialogo-retrato" aria-hidden="true">
        {retrato ? <img src={`/api/mundo/retrato/${retrato}`} alt="" /> : <span>{npc.icone || '🙂'}</span>}
      </div>
      <div className="mundo-dialogo-corpo">
        <div className="mundo-dialogo-nome">{npc.nome}</div>
        {log.length > 0 && (
          <ol className="mundo-dialogo-log">
            {log.map((l, i) => <li key={i} className={l.quem === 'Você' ? 'voce' : ''}><b>{l.quem}:</b> {l.texto}</li>)}
          </ol>
        )}
        {!estado && !erro && <p className="muted">…</p>}
        {estado?.fim && !estado.encerrou && <p className="muted">{npc.nome} não tem nada a dizer agora.</p>}
        {estado?.texto && (
          <p className={`mundo-dialogo-fala ${estado.especial ? 'especial' : ''}`} aria-live="polite">
            {estado.especial && <span className="mundo-especial" title="Fala especial">✦ </span>}{estado.texto}
          </p>
        )}
        {anotado && <p className="small mundo-anotado">📔 Anotado no seu Diário.</p>}
        {erro && <div className="msg erro">{erro}</div>}
        <div className="mundo-dialogo-opcoes" ref={fim}>
          {!acabou && estado?.respostas?.map((r) => (
            <button key={r.id} className={`btn ${r.especial ? 'especial' : ''}`} disabled={pend} onClick={() => ir(r)}>
              {r.especial && <span className="mundo-especial" aria-label="Resposta especial">✦ </span>}{r.texto}
            </button>
          ))}
          {acabou && (
            <>
              {estado?.encerrou && <p className="small muted" style={{ margin: '0 0 6px' }}>A conversa termina.</p>}
              <button className="btn" disabled={pend} onClick={recomecar}>Falar de novo</button>
              <button className="btn" onClick={onFechar}>Sair da conversa</button>
            </>
          )}
          {!acabou && <button className="btn mundo-dialogo-sair" onClick={onFechar}>Sair</button>}
        </div>
      </div>
    </div>
  );
}
