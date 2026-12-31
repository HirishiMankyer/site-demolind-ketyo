'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { salvarApelidos } from '../app/acoes/wiki';

// Apelidos da página: cada um numa caixinha. A equipe apaga no ✕ e adiciona no campo.
const alfabetica = (l) => [...l].sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));

export default function ApelidosWiki({ slug, apelidos, equipe }) {
  const router = useRouter();
  const [lista, setLista] = useState(() => alfabetica(apelidos || []));
  const [novo, setNovo] = useState('');
  const [erro, setErro] = useState('');
  const [pend, iniciar] = useTransition();
  const gravar = (l0) => { const l = alfabetica(l0); setLista(l); setErro(''); iniciar(async () => { const r = await salvarApelidos(slug, l.join(',')); if (r?.erro) { setErro(r.erro); setLista(lista); } else router.refresh(); }); };
  const adicionar = () => {
    const itens = novo.split(',').map((x) => x.trim()).filter(Boolean);
    if (!itens.length) return;
    gravar([...new Set([...lista, ...itens])].slice(0, 30)); setNovo('');
  };
  if (!equipe && !lista.length) return null;
  return (
    <div style={{ marginTop: 12 }}>
      <b>Apelidos</b> <span className="muted">(também viram link para esta página)</span>
      <div className="chips" style={{ marginTop: 6 }}>
        {lista.map((a) => (
          <span key={a} className="chip">{a}{equipe && <button className="chip-x" disabled={pend} aria-label={`Tirar o apelido ${a}`} title="Tirar apelido" onClick={() => gravar(lista.filter((x) => x !== a))}>✕</button>}</span>
        ))}
        {!lista.length && <span className="muted">Nenhum apelido ainda.</span>}
        {equipe && (
          <span className="row" style={{ gap: 4 }}>
            <input className="input chip-input" value={novo} maxLength={60} placeholder="+ apelido (Enter)" onChange={(e) => setNovo(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); adicionar(); } }} />
            {novo.trim() && <button className="btn" disabled={pend} onClick={adicionar}>Adicionar</button>}
          </span>
        )}
      </div>
      {erro && <div className="msg erro" style={{ marginTop: 6 }}>{erro}</div>}
    </div>
  );
}
