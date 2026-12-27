'use client';
import Link from 'next/link';
import { useState } from 'react';

const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function WikiSearch({ pages, autoFocus = false }) {
  const [q, setQ] = useState('');
  const hits = q.trim() ? pages.filter((p) => norm(p.name + ' ' + p.summary).includes(norm(q.trim()))).slice(0, 12) : [];
  return (
    <div>
      <label htmlFor="busca-wiki" className="small muted" style={{ display: 'block', marginBottom: 6 }}>Buscar na wiki</label>
      <input id="busca-wiki" className="search" style={{ width: '100%', height: 40, fontSize: 15 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Digite um termo, como Witsi ou Caminho" autoFocus={autoFocus} />
      {q.trim() && (
        <div className="list" style={{ marginTop: 8 }}>
          {hits.length ? hits.map((p) => (
            <Link key={p.slug} href={`/wiki/${p.slug}`}><span style={{ color: 'var(--accent)' }}>{p.name}</span><span className="muted small" style={{ textAlign: 'right' }}>{p.folder}</span></Link>
          )) : <div className="small muted" style={{ padding: '10px 14px' }}>Nada encontrado para “{q}”.</div>}
        </div>
      )}
    </div>
  );
}
