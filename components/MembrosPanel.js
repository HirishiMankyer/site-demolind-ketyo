'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import Avatar from './Avatar';
import { clienteNavegador } from '../lib/supabase/browser';

const GRUPOS = [['narrador', 'Narrador'], ['editor', 'Editores'], ['jogador', 'Jogadores'], ['leitor', 'Leitores']];

function tempo(data) {
  if (!data) return '';
  const meses = Math.floor((Date.now() - new Date(data + 'T12:00:00')) / (30.44 * 86400000));
  if (meses < 1) return 'no RPG há menos de um mês';
  const a = Math.floor(meses / 12), m = meses % 12;
  return 'no RPG há ' + [a && `${a} ${a === 1 ? 'ano' : 'anos'}`, m && `${m} ${m === 1 ? 'mês' : 'meses'}`].filter(Boolean).join(' e ');
}

export default function MembrosPanel({ onClose }) {
  const [lista, setLista] = useState(null);
  useEffect(() => {
    const sb = clienteNavegador();
    let vivo = true;
    const carregar = async () => {
      const { data, error } = await sb.rpc('membros_online');
      if (error) console.error('on-line:', error.message);
      if (vivo) setLista(data || []);
    };
    carregar();
    const t = setInterval(carregar, 30000);
    window.addEventListener('dk-presenca', carregar); // atualiza logo depois de marcar a própria presença
    return () => { vivo = false; clearInterval(t); window.removeEventListener('dk-presenca', carregar); };
  }, []);
  return (
    <aside className="membros" aria-label="Membros on-line">
      <div className="row" style={{ justifyContent: 'space-between', padding: '0 6px' }}>
        <b style={{ fontSize: 14 }}>On-line {lista ? `· ${lista.length}` : ''}</b>
        <button className="btn" onClick={onClose} aria-label="Fechar lista de membros">✕</button>
      </div>
      {!lista && <p className="small muted" style={{ padding: '0 6px' }}>Carregando…</p>}
      {lista && !lista.length && <p className="small muted" style={{ padding: '0 6px' }}>Ninguém on-line agora.</p>}
      {lista && GRUPOS.map(([cargo, titulo]) => {
        const g = lista.filter((m) => m.cargo === cargo);
        if (!g.length) return null;
        return (
          <section key={cargo}>
            <h3>{titulo} — {g.length}</h3>
            {g.map((m) => (
              <Link key={m.id} href={`/membros/${m.id}`} className={`membro ${m.invisivel ? 'invis' : ''}`}>
                <span className="dot"><Avatar perfil={m} /></span>
                <span style={{ minWidth: 0 }}>
                  <span className="nome">{m.nome}{m.invisivel && <span className="tag rascunho">invisível</span>}</span>
                  {cargo === 'jogador' && m.protagonistas?.length > 0 && <span className="sub" style={{ display: 'block' }}>{m.protagonistas.join(', ')} · {tempo(m.no_rpg_desde)}</span>}
                  {m.local && <span className="sub" style={{ display: 'block' }}>{m.local}{m.local_oculto && <span className="tag oculta">oculto</span>}</span>}
                </span>
              </Link>
            ))}
          </section>
        );
      })}
    </aside>
  );
}
