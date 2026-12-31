'use client';
import { useState } from 'react';
import { EMOJIS } from '../../lib/forum';

// Barra de reações: 👍 sempre à vista, os outros emojis no "＋". Passar o mouse mostra quem reagiu.
export default function Reacoes({ lista = [], eu, nomes = {}, onReagir, desligado }) {
  const [aberto, setAberto] = useState(false);
  const por = {};
  for (const r of lista) (por[r.emoji] ||= []).push(r.perfil);
  const mostrar = EMOJIS.filter((e) => e === '👍' || por[e]?.length);
  const botao = (e) => {
    const quem = por[e] || [];
    const meu = quem.includes(eu);
    return (
      <button key={e} type="button" className={`reacao ${meu ? 'minha' : ''}`} disabled={desligado} onClick={() => onReagir(e)}
        title={quem.length ? quem.map((p) => nomes[p] || 'Membro').join(', ') : e === '👍' ? 'Curtir' : ''} aria-pressed={meu}>
        <span>{e}</span>{quem.length > 0 && <b>{quem.length}</b>}
      </button>
    );
  };
  return (
    <div className="reacoes">
      {mostrar.map(botao)}
      {!desligado && (
        <span className="reacao-mais">
          <button type="button" className="reacao" onClick={() => setAberto(!aberto)} aria-expanded={aberto} aria-label="Reagir com emoji" title="Reagir com emoji">＋</button>
          {aberto && <span className="reacao-painel" onMouseLeave={() => setAberto(false)}>{EMOJIS.map((e) => <button key={e} type="button" onClick={() => { onReagir(e); setAberto(false); }}>{e}</button>)}</span>}
        </span>
      )}
    </div>
  );
}
