'use client';
import { fmtContagem } from '../lib/contagem';
// Botão redondo ⌄ que leva ao fim do chat (com o número de mensagens novas abaixo)
export default function BotaoFim({ visivel, n = 0, onClick }) {
  if (!visivel) return null;
  return (
    <button type="button" className="botao-fim" onClick={onClick} aria-label={n ? `Ir para o fim · ${n} mensagens novas` : 'Ir para o fim'} title="Ir para o fim">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
      {n > 0 && <span className="botao-fim-n">{fmtContagem(n)}</span>}
    </button>
  );
}
