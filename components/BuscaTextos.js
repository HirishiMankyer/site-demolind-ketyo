'use client';
import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import { buscarSessoes, buscarBiblioteca } from '../app/acoes/busca';
import { partesBusca } from '../lib/textoBusca';
import { RPGS, rotuloRpg } from '../lib/rpgs';

const TZ = 'America/Sao_Paulo';
const quando = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });

export const Marcado = ({ texto, q }) => <>{partesBusca(texto, q).map((p, i) => (p.achado ? <mark key={i}>{p.t}</mark> : <span key={i}>{p.t}</span>))}</>;

// Barra de busca de textos: modo "sessoes" (aba Sessões) ou "biblioteca"
export default function BuscaTextos({ modo = 'sessoes' }) {
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState('todas');
  const [rpg, setRpg] = useState('');
  const [res, setRes] = useState(null);
  const [pend, iniciar] = useTransition();
  const t = useRef(null);
  useEffect(() => {
    clearTimeout(t.current);
    if (q.trim().length < 2) { setRes(null); return; }
    t.current = setTimeout(() => iniciar(async () => {
      setRes(modo === 'biblioteca' ? await buscarBiblioteca({ q, rpg }) : await buscarSessoes({ q, estado, rpg }));
    }), 450);
    return () => clearTimeout(t.current);
  }, [q, estado, rpg, modo]);
  return (
    <div className="busca-textos card">
      <div className="row" style={{ gap: 6 }}>
        <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '1 1 260px' }}
          placeholder={modo === 'biblioteca' ? '🔍 Buscar um trecho em todos os capítulos da Biblioteca…' : '🔍 Buscar um texto nas sessões (A.N., A.P., SC, SP, privadas)…'} aria-label="Buscar texto" />
        <select className="input" style={{ flex: '0 1 170px' }} value={rpg} onChange={(e) => setRpg(e.target.value)} aria-label="RPG">
          <option value="">Todos os RPGs</option>
          {RPGS.map((r) => <option key={r} value={r}>{rotuloRpg({ rpg: r })}</option>)}
        </select>
      </div>
      {modo === 'sessoes' && (
        <div className="row" style={{ gap: 6, marginTop: 8 }}>
          {[['todas', 'Todas'], ['ao_vivo', 'Ao vivo e pausadas'], ['encerradas', 'Encerradas']].map(([k, r]) => <button key={k} className="btn" aria-pressed={estado === k} onClick={() => setEstado(k)}>{r}</button>)}
        </div>
      )}
      {pend && <p className="small muted" style={{ margin: '10px 0 0' }}>Buscando…</p>}
      {res?.erro && <div className="msg erro" style={{ marginTop: 10 }}>{res.erro}</div>}
      {res && !res.erro && !pend && (
        <div className="busca-res">
          <div className="small muted">{res.itens.length ? `${res.itens.length}${res.mais ? '+' : ''} resultado${res.itens.length > 1 ? 's' : ''}` : 'Nada encontrado.'}</div>
          {res.itens.map((i) => (
            <Link key={i.id} href={i.href} className="busca-item">
              <div className="small"><b>{i.onde}</b>{i.aoVivo && <span className="tag cargo">ao vivo</span>} <span className="muted">· {i.canal}{i.quem ? ` · ${i.quem}` : ''}{i.em ? ` · ${quando(i.em)}` : ''}</span></div>
              <div className="busca-trecho"><Marcado texto={i.trecho} q={q} /></div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
