'use client';
import { useState } from 'react';
import Avatar from '../Avatar';
import { rotulosCargo } from '../../lib/cargos';

const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function EscolherMembros({ titulo, membros, eu, excluir = [], comTitulo = false, onConfirmar, onCancelar }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState([]);
  const [nome, setNome] = useState('');
  const lista = Object.values(membros).filter((p) => p.id !== eu && !excluir.includes(p.id) && norm(p.nome).includes(norm(q))).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <b>{titulo}</b>
      <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar pelo nome…" autoFocus />
      <div className="escolher-lista">
        {lista.map((p) => (
          <label key={p.id} className="row escolher-item">
            <input type="checkbox" checked={sel.includes(p.id)} onChange={(e) => setSel(e.target.checked ? [...sel, p.id] : sel.filter((x) => x !== p.id))} />
            <Avatar perfil={p} /> <span>{p.nome} <span className="small muted">{rotulosCargo(p).join(' · ')}</span></span>
          </label>
        ))}
        {!lista.length && <p className="small muted">Ninguém encontrado.</p>}
      </div>
      {comTitulo && sel.length > 1 && <input className="input" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} placeholder="Nome do grupo (opcional)" />}
      <div className="row" style={{ gap: 6 }}>
        <button className="btn primary" disabled={!sel.length} onClick={() => onConfirmar(sel, nome)}>{comTitulo ? 'Abrir conversa' : 'Chamar'}{sel.length ? ` (${sel.length})` : ''}</button>
        <button className="btn" onClick={onCancelar}>Cancelar</button>
      </div>
    </div>
  );
}
