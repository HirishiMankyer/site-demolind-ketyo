'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import NovidadesWiki from './NovidadesWiki';

// Seletor da página inicial da Wiki: atualizadas, postadas, lidas e as que faltam ler ou terminar.
const OPCOES = [
  ['atualizadas', '🔄 Atualizadas recentemente'],
  ['postadas', '🆕 Postadas recentemente'],
  ['faltam', '📖 Faltam ler ou terminar'],
  ['lidas', '✅ Lidas']
];
const FILTRO_FALTAM = [['tudo', 'Todas'], ['parcial', 'Comecei'], ['atualizada', 'Atualizadas depois que li'], ['nunca', 'Nunca abri']];

export default function SeletorWiki({ listas, logado }) {
  const [aba, setAba] = useState('atualizadas');
  const [filtro, setFiltro] = useState('tudo');
  const [mais, setMais] = useState(false);
  useEffect(() => { try { const a = localStorage.getItem('dk-wiki-lista'); if (OPCOES.some(([k]) => k === a)) setAba(a); } catch {} }, []);
  const escolher = (k) => { setAba(k); setMais(false); try { localStorage.setItem('dk-wiki-lista', k); } catch {} };

  let itens = listas[aba] || [];
  if (aba === 'faltam' && filtro !== 'tudo') itens = itens.filter((p) => p.leitura === filtro);
  const LIMITE = 24;
  const mostrar = mais ? itens : itens.slice(0, LIMITE);
  const vazio = {
    atualizadas: 'Nenhuma wiki foi atualizada depois de postada.',
    postadas: 'Nenhuma wiki postada ainda.',
    faltam: filtro === 'tudo' ? 'Você já leu todas as wikis por inteiro. 🎉' : 'Nenhuma wiki neste filtro.',
    lidas: 'Você ainda não leu nenhuma wiki por inteiro.'
  }[aba];

  return (
    <section style={{ marginTop: 22 }}>
      <div className="seletor-wiki" role="tablist" aria-label="Listas da Wiki">
        {OPCOES.map(([k, t]) => (
          <button key={k} role="tab" aria-selected={aba === k} className={`btn ${aba === k ? 'on' : ''}`} onClick={() => escolher(k)}>
            {t}{(k === 'faltam' || k === 'lidas') && logado && <span className="seletor-n">{(listas[k] || []).length}</span>}
          </button>
        ))}
      </div>
      {aba === 'faltam' && logado && (
        <div className="row small" style={{ gap: 6, margin: '10px 0 0' }}>
          {FILTRO_FALTAM.map(([k, t]) => <button key={k} className={`btn chip ${filtro === k ? 'on' : ''}`} onClick={() => { setFiltro(k); setMais(false); }}>{t}</button>)}
        </div>
      )}
      {(aba === 'faltam' || aba === 'lidas') && !logado
        ? <p className="small muted">Entre na sua conta para acompanhar o que você já leu.</p>
        : !itens.length ? <p className="small muted" style={{ marginTop: 12 }}>{vazio}</p> : (
          <div className="grid" style={{ marginTop: 12 }}>
            {mostrar.map((p) => (
              <Link key={p.slug} href={`/wiki/${p.slug}`} className="card" style={{ display: 'block' }}>
                <div style={{ fontWeight: 600, color: 'var(--accent)' }}>
                  {p.name}{p.estado !== 'publicada' && <span className={`tag ${p.estado}`}>{p.estado}</span>}
                  {aba === 'atualizadas' && <NovidadesWiki slug={p.slug} nome={p.name} notas={p.notas} quando={p.data} compacto />}
                </div>
                {p.data && <div className="small muted" style={{ marginTop: 2 }}>{aba === 'atualizadas' ? 'atualizada' : 'postada'} {p.data}</div>}
                {(aba === 'faltam' || aba === 'lidas') && (
                  <div className="seletor-leitura small">
                    <div className="barra"><span style={{ width: (p.leitura === 'atualizada' ? 0 : p.pct) + '%' }} /></div>
                    <span className={p.leitura === 'atualizada' ? 'aviso' : 'muted'}>
                      {p.leitura === 'inteira' ? 'Lida inteira' : p.leitura === 'parcial' ? `Parou em ${p.pct}%` : p.leitura === 'atualizada' ? 'Atualizada depois que você leu' : 'Ainda não abriu'}
                    </span>
                  </div>
                )}
                <div className="small muted" style={{ marginTop: 4, lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{p.summary}</div>
              </Link>
            ))}
          </div>
        )}
      {itens.length > LIMITE && !mais && <p style={{ marginTop: 12 }}><button className="btn" onClick={() => setMais(true)}>Mostrar todas ({itens.length})</button></p>}
    </section>
  );
}
