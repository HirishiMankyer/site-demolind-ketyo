'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Blocks } from '../Blocks';
import Infobox from '../Infobox';

const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Painel de conteúdo: ficha (a wiki do personagem), técnicas ou qualquer página que a pessoa possa ver.
export default function PainelWiki({ pagina, abrir, paginas, fichas }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [q, setQ] = useState('');
  const caixa = useRef(null);
  useEffect(() => {
    if (!pagina) return;
    let vivo = true;
    setDados(null); setErro('');
    fetch(`/api/wiki/${pagina}`).then((r) => r.json()).then((d) => { if (!vivo) return; if (d.erro) setErro(d.erro); else setDados(d); }).catch(() => vivo && setErro('Não consegui abrir a página.'));
    return () => { vivo = false; };
  }, [pagina]);
  useEffect(() => { // rola até o primeiro trecho encontrado
    if (!q) return;
    const t = setTimeout(() => caixa.current?.querySelector('mark')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150);
    return () => clearTimeout(t);
  }, [q, dados]);
  const sugestoes = useMemo(() => (q.length < 2 ? [] : paginas.filter((p) => norm(p.name).includes(norm(q))).slice(0, 6)), [q, paginas]);
  const clique = (e) => { const a = e.target.closest?.('a.wl'); if (a?.dataset.slug) { e.preventDefault(); abrir(a.dataset.slug); setQ(''); } };
  return (
    <div className="painel-wiki">
      <div className="row" style={{ gap: 6, marginBottom: 8 }}>
        {fichas.map((f) => <button key={f.slug} className="btn" aria-pressed={pagina === f.slug} onClick={() => abrir(f.slug)}>Ficha: {f.nome}</button>)}
      </div>
      <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar técnica, termo ou página…" aria-label="Buscar na página aberta ou na wiki" />
      {sugestoes.length > 0 && (
        <div className="sugestoes">{sugestoes.map((p) => <button key={p.slug} className="btn" onClick={() => { abrir(p.slug); setQ(''); }}>{p.name}</button>)}</div>
      )}
      <div className="painel-wiki-corpo" ref={caixa} onClickCapture={clique}>
        {!pagina && <p className="small muted">Clique numa palavra com link na cena, abra sua ficha ou busque uma página acima.</p>}
        {erro && <p className="small muted">{erro}</p>}
        {pagina && !dados && !erro && <p className="small muted">Abrindo…</p>}
        {dados && (
          <>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <b>{dados.title}</b>
              <a className="small wl" href={`/wiki/${dados.slug}`} target="_blank" rel="noopener">abrir na wiki</a>
            </div>
            {dados.estado !== 'publicada' && <div className="aviso-equipe" style={{ marginTop: 8 }}>{dados.estado === 'oculta' ? 'Wiki oculta' : 'Rascunho'}: só a equipe vê.</div>}
            {dados.abas?.length > 1 && (
              <div className="painel-abas" role="tablist">{dados.abas.map((a) => <button key={a.slug} className="btn" role="tab" aria-pressed={a.slug === dados.slug} onClick={() => abrir(a.slug)}>{a.nome}</button>)}</div>
            )}
            {dados.ficha && <Infobox ficha={dados.ficha} slugFoto={dados.fotoSlug} temFoto={dados.temFoto} fechada compacta />}
            <Blocks blocks={dados.blocks} q={q} />
          </>
        )}
      </div>
    </div>
  );
}
