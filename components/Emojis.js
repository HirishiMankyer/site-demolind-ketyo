'use client';
import { useRef, useState } from 'react';
import { useFora } from '../lib/useFora';

const GRUPOS = [
  ['😀', ['😀', '😁', '😂', '🤣', '😊', '😍', '🥰', '😘', '😎', '🤩', '🥳', '😏', '😌', '😴', '🤔', '🤨', '😐', '😶', '🙄', '😬', '😮', '😱', '😨', '😢', '😭', '😤', '😡', '🤬', '🥺', '😳', '🤯', '🫠', '😇', '🤭', '🫡', '🤫', '😈', '💀', '👻', '🤡']],
  ['👍', ['👍', '👎', '👏', '🙌', '🙏', '🤝', '💪', '👀', '✌️', '🤞', '👋', '🫶', '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '💔', '💯', '🔥', '✨', '⭐', '🌟', '💥', '💫', '🎉', '🎊']],
  ['⚔️', ['⚔️', '🗡️', '🛡️', '🏹', '🪄', '🔮', '📜', '📖', '🎲', '🧪', '💎', '👑', '🐉', '🐺', '🦊', '🦅', '🌙', '☀️', '⚡', '❄️', '🌊', '🌪️', '🌋', '🌑', '☠️', '⛓️', '🗝️', '🏰', '⛩️', '🩸']]
];

// Botão 😀 que abre uma grade de emojis; escolher um coloca no texto.
export default function Emojis({ onEscolher, desabilitado }) {
  const [aberto, setAberto] = useState(false);
  const [g, setG] = useState(0);
  const caixa = useRef(null);
  useFora(aberto, () => setAberto(false), caixa);
  return (
    <span className="emojis-wrap" ref={caixa}>
      <button type="button" className="comp-ico" disabled={desabilitado} onClick={() => setAberto(!aberto)} aria-expanded={aberto} title="Emojis" aria-label="Emojis">😀</button>
      {aberto && (
        <div className="emojis-pop" role="dialog" aria-label="Escolher emoji">
          <div className="row" style={{ gap: 4, marginBottom: 6 }}>{GRUPOS.map(([ic], i) => <button key={ic} type="button" className="btn" aria-pressed={g === i} onClick={() => setG(i)}>{ic}</button>)}</div>
          <div className="emojis-grade">{GRUPOS[g][1].map((e) => <button key={e} type="button" onClick={() => onEscolher(e)} aria-label={e}>{e}</button>)}</div>
        </div>
      )}
    </span>
  );
}
