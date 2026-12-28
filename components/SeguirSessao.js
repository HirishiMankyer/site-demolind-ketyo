'use client';
import { useState } from 'react';
import { clienteNavegador } from '../lib/supabase/browser';

// Botão 🔔 Seguir / Seguindo de uma sessão marcada ou de um capítulo.
export default function SeguirSessao({ agenda = null, capitulo = null, inicial = false, compacto = false }) {
  const [seg, setSeg] = useState(inicial);
  const [ocupado, setOcupado] = useState(false);
  const trocar = async () => {
    setOcupado(true);
    const { error } = await clienteNavegador().rpc('seguir_sessao', { p_agenda: agenda, p_capitulo: capitulo, p_seguir: !seg });
    setOcupado(false);
    if (error) alert(/seguir_sessao/.test(error.message) ? 'Falta rodar o avisos-sessoes.sql no Supabase.' : error.message);
    else setSeg(!seg);
  };
  return (
    <button className="btn" aria-pressed={seg} disabled={ocupado} onClick={trocar} title={seg ? 'Você recebe os avisos desta sessão. Toque para deixar de seguir.' : 'Receber os avisos desta sessão'}>
      {seg ? '🔔 Seguindo' : compacto ? '🔕 Seguir' : '🔕 Seguir sessão'}
    </button>
  );
}
