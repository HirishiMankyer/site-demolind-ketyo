'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import Avatar from './Avatar';

const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const CARGOS = { narrador: 'Narrador', editor: 'Editor', jogador: 'Jogador', leitor: 'Leitor' };

// Lista com busca por nome (ou apelido, ou protagonista) para escolher o membro a editar.
export default function BuscaMembros({ membros, atual }) {
  const [q, setQ] = useState('');
  const [cargo, setCargo] = useState('');
  const lista = useMemo(() => membros.filter((m) => (!cargo || m.cargo === cargo) && (!q || norm([m.nome, ...(m.apelidos || []), ...(m.protagonistas || [])].join(' ')).includes(norm(q)))), [membros, q, cargo]);
  return (
    <div className="busca-membros">
      <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar pelo nome…" aria-label="Buscar membro pelo nome" autoFocus />
      <select className="input" value={cargo} onChange={(e) => setCargo(e.target.value)} aria-label="Filtrar por cargo" style={{ marginTop: 6 }}>
        <option value="">Todos os cargos ({membros.length})</option>
        {Object.entries(CARGOS).map(([k, t]) => <option key={k} value={k}>{t} ({membros.filter((m) => m.cargo === k).length})</option>)}
      </select>
      <div className="busca-lista">
        {lista.map((m) => (
          <Link key={m.id} href={`/equipe/membros?m=${m.id}`} className={`membro ${m.id === atual ? 'on' : ''}`} scroll={false}>
            <Avatar perfil={m} />
            <span style={{ minWidth: 0 }}>
              <span className="nome">{m.nome}</span>
              <span className="sub" style={{ display: 'block' }}>{CARGOS[m.cargo]}{m.protagonistas?.length ? ` · ${m.protagonistas.join(', ')}` : ''}</span>
            </span>
          </Link>
        ))}
        {!lista.length && <p className="small muted" style={{ padding: '0 6px' }}>Ninguém com esse nome.</p>}
      </div>
    </div>
  );
}
