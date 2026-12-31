'use client';
import { useEffect, useState } from 'react';

// Campo de busca que esconde os itens da lista (com data-busca) que não batem com o texto.
const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function BuscaNaLista({ lista, placeholder = 'Buscar pelo nome…' }) {
  const [q, setQ] = useState('');
  const [n, setN] = useState(null);
  useEffect(() => {
    const caixa = document.getElementById(lista); if (!caixa) return;
    const t = norm(q.trim()); let vistos = 0;
    for (const el of caixa.querySelectorAll('[data-busca]')) { const ok = !t || norm(el.dataset.busca).includes(t); el.hidden = !ok; if (ok) vistos++; }
    setN(t ? vistos : null);
  }, [q, lista]);
  return (
    <div className="row" style={{ gap: 8 }}>
      <input className="search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} style={{ flex: '1 1 220px', maxWidth: 360 }} />
      {n !== null && <span className="small muted">{n === 0 ? 'Ninguém com esse nome' : `${n} encontrado${n > 1 ? 's' : ''}`}</span>}
    </div>
  );
}
