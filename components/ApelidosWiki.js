'use client';
import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { salvarApelidos } from '../app/acoes/wiki';

// Apelidos da página: cada um numa caixinha. A equipe apaga no ✕ e adiciona no campo.
const alfabetica = (l) => [...l].sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));

export default function ApelidosWiki({ slug, apelidos, equipe }) {
  const router = useRouter();
  const [lista, setLista] = useState(() => alfabetica(apelidos || []));
  const [novo, setNovo] = useState('');
  const [editando, setEditando] = useState(null); // { de: apelido antigo, texto }
  const [erro, setErro] = useState('');
  const [pend, iniciar] = useTransition();
  const gravar = (l0) => { const l = alfabetica(l0); setLista(l); setErro(''); iniciar(async () => { const r = await salvarApelidos(slug, l.join(',')); if (r?.erro) { setErro(r.erro); setLista(lista); } else router.refresh(); }); };
  const adicionar = () => {
    const itens = novo.split(',').map((x) => x.trim()).filter(Boolean);
    if (!itens.length) return;
    gravar([...new Set([...lista, ...itens])].slice(0, 30)); setNovo('');
  };
  // corrigir um apelido sem precisar apagar e adicionar de novo
  const feito = useRef(false); // Enter e o "sair do campo" não salvam duas vezes
  const salvarEdicao = () => {
    if (!editando || feito.current) return;
    feito.current = true;
    const t = editando.texto.trim();
    setEditando(null);
    if (!t || t === editando.de) return;
    if (lista.some((x) => x !== editando.de && x.toLowerCase() === t.toLowerCase())) { setErro(`O apelido "${t}" já existe.`); return; }
    gravar(lista.map((x) => (x === editando.de ? t : x)));
  };
  if (!equipe && !lista.length) return null;
  return (
    <div style={{ marginTop: 12 }}>
      <b>Apelidos</b> <span className="muted">(também viram link para esta página{equipe ? '; clique num apelido para corrigir' : ''})</span>
      <div className="chips" style={{ marginTop: 6 }}>
        {lista.map((a) => editando?.de === a ? (
          <span key={a} className="chip chip-editando">
            <input className="input chip-input" autoFocus value={editando.texto} maxLength={60} aria-label={`Corrigir o apelido ${a}`}
              onChange={(e) => setEditando({ ...editando, texto: e.target.value.replace(/,/g, '') })}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); salvarEdicao(); } if (e.key === 'Escape') { feito.current = true; setEditando(null); } }}
              onBlur={salvarEdicao} style={{ width: Math.max(80, editando.texto.length * 9 + 24) }} />
          </span>
        ) : (
          <span key={a} className="chip">{equipe
            ? <button type="button" className="chip-texto" disabled={pend} title="Clique para corrigir" onClick={() => { feito.current = false; setEditando({ de: a, texto: a }); }}>{a}</button>
            : a}{equipe && <button className="chip-x" disabled={pend} aria-label={`Tirar o apelido ${a}`} title="Tirar apelido" onClick={() => gravar(lista.filter((x) => x !== a))}>✕</button>}</span>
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
