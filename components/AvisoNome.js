'use client';
import { marcarAvisoNome } from '../app/acoes/conta';

export default function AvisoNome({ avisos }) {
  if (!avisos.length) return null;
  const a = avisos[0];
  return (
    <div className="aviso-equipe row" style={{ justifyContent: 'space-between' }}>
      <span>Seu nome foi alterado de <b>{a.nome_anterior}</b> para <b>{a.nome_novo}</b> pela equipe, para seguir as regras de nomes. Ele fica travado até a equipe liberar.</span>
      <button className="btn" onClick={() => marcarAvisoNome()}>Entendi</button>
    </div>
  );
}
