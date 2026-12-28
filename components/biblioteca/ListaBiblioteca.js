'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import SituacaoCapitulo from './SituacaoCapitulo';

const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Lista da Biblioteca com filtro por RPG e busca por número, título ou protagonista.
export default function ListaBiblioteca({ grupos }) {
  const [rpg, setRpg] = useState('');
  const [q, setQ] = useState('');
  const [rev, setRev] = useState('');
  const filtrados = useMemo(() => {
    const t = norm(q.trim()); const num = /^\d+$/.test(t) ? Number(t) : null;
    return grupos.filter((g) => !rpg || g.rpg === rpg).map((g) => ({
      ...g,
      lista: g.lista.filter((c) => {
        if (rev === 'sim' && !(c.revisado || c.tipo === 'narracao')) return false;
        if (rev === 'nao' && (c.revisado || c.tipo === 'narracao')) return false;
        if (!t) return true;
        if (num !== null) return c.numero === num;
        return norm(c.titulo).includes(t) || norm(`capitulo ${c.numero}`).includes(t) || (c.protagonistas || []).some((p) => norm(p.nome).includes(t));
      })
    })).filter((g) => g.lista.length);
  }, [grupos, rpg, q, rev]);
  const total = filtrados.reduce((n, g) => n + g.lista.length, 0);
  return (
    <>
      <div className="card filtros-bib">
        <select value={rpg} onChange={(e) => setRpg(e.target.value)} aria-label="RPG"><option value="">Todos os RPGs</option>{grupos.map((g) => <option key={g.rpg} value={g.rpg}>{g.rpg}</option>)}</select>
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Número, título ou protagonista…" aria-label="Buscar capítulo" />
        <select value={rev} onChange={(e) => setRev(e.target.value)} aria-label="Revisão"><option value="">Revisados ou não</option><option value="sim">Só revisados</option><option value="nao">Sem revisão</option></select>
        {(rpg || q || rev) && <span className="small muted">{total} capítulo(s) · <button className="link-btn" onClick={() => { setRpg(''); setQ(''); setRev(''); }}>limpar</button></span>}
      </div>
      {!filtrados.length && <div className="card small muted">Nenhum capítulo encontrado.</div>}
      {filtrados.map((g) => (
        <section key={g.rpg} style={{ marginBottom: 24 }}>
          <h2 className="dk-h1" style={{ background: g.base === 'Gaiden' ? '#7a4b1f' : '#3c3489', borderLeftColor: g.base === 'Gaiden' ? '#4a2d12' : '#26215c' }}>{g.rpg.toUpperCase()}</h2>
          <div className="list">
            {g.lista.map((c) => (
              <Link key={c.id} href={`/biblioteca/${c.id}`} className="item-cap">
                <span><b>Capítulo {c.numero}</b>{c.titulo ? ` · ${c.titulo}` : ''}
                  {c.protagonistas?.length > 0 && <span className="small muted" style={{ display: 'block' }}>Protagonistas: {c.protagonistas.map((p) => p.nome).join(', ')}</span>}
                </span>
                <SituacaoCapitulo c={c} />
              </Link>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
