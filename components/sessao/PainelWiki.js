'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BlocosSecoes, Sumario, itensDoSumario, abrirAte, abrirTodos } from '../Secoes';
import Infobox from '../Infobox';

const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Painel de conteúdo: ficha (a wiki do personagem), técnicas ou qualquer página que a pessoa possa ver.
export default function PainelWiki({ pagina, abrir, paginas, fichas }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [q, setQ] = useState('');       // abrir outra página
  const [qp, setQp] = useState('');     // buscar dentro da página aberta
  const [achado, setAchado] = useState({ i: 0, n: 0 });
  const [verSumario, setVerSumario] = useState(false);
  const caixa = useRef(null);
  const sumario = useMemo(() => (dados ? itensDoSumario(dados.blocks) : []), [dados]);
  useEffect(() => {
    if (!pagina) return;
    let vivo = true;
    setDados(null); setErro('');
    fetch(`/api/wiki/${pagina}`).then((r) => r.json()).then((d) => { if (!vivo) return; if (d.erro) setErro(d.erro); else setDados(d); }).catch(() => vivo && setErro('Não consegui abrir a página.'));
    return () => { vivo = false; };
  }, [pagina]);
  useEffect(() => { setQp(''); setVerSumario(false); }, [pagina]);
  // marca os trechos achados, conta e leva ao primeiro (abrindo os tópicos fechados em volta)
  const mostrar = (i) => {
    const ms = [...(caixa.current?.querySelectorAll('mark') || [])];
    if (!ms.length) { setAchado({ i: 0, n: 0 }); return; }
    const k = ((i % ms.length) + ms.length) % ms.length;
    ms.forEach((m, j) => m.classList.toggle('atual', j === k));
    abrirAte(ms[k]); ms[k].scrollIntoView({ block: 'center', behavior: 'smooth' });
    setAchado({ i: k, n: ms.length });
  };
  useEffect(() => {
    if (!qp) { setAchado({ i: 0, n: 0 }); return; }
    const t = setTimeout(() => mostrar(0), 150);
    return () => clearTimeout(t);
  }, [qp, dados]); // eslint-disable-line
  const irPara = (t) => {
    const el = [...(caixa.current?.querySelectorAll('[id]') || [])].find((x) => x.id === t.id);
    if (!el) return;
    abrirAte(el); el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  const sugestoes = useMemo(() => (q.length < 2 ? [] : paginas.filter((p) => norm(p.name).includes(norm(q))).slice(0, 6)), [q, paginas]);
  const clique = (e) => { const a = e.target.closest?.('a.wl'); if (a?.dataset.slug) { e.preventDefault(); abrir(a.dataset.slug); setQ(''); } };
  return (
    <div className="painel-wiki">
      <div className="row" style={{ gap: 6, marginBottom: 8 }}>
        {fichas.map((f) => <button key={f.slug} className="btn" aria-pressed={pagina === f.slug} onClick={() => abrir(f.slug)}>Ficha: {f.nome}</button>)}
      </div>
      <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Abrir outra página (técnica, termo…)" aria-label="Abrir outra página da wiki" />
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
            <div className="painel-busca">
              <input className="input" value={qp} onChange={(e) => setQp(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') mostrar(achado.i + (e.shiftKey ? -1 : 1)); }} placeholder="Buscar nesta wiki…" aria-label="Buscar dentro da página aberta" />
              {qp && <span className="small muted">{achado.n ? `${achado.i + 1}/${achado.n}` : '0'}</span>}
              {qp && achado.n > 1 && <><button className="btn" aria-label="Anterior" onClick={() => mostrar(achado.i - 1)}>‹</button><button className="btn" aria-label="Próximo" onClick={() => mostrar(achado.i + 1)}>›</button></>}
              {sumario.length > 0 && <button className="btn" aria-pressed={verSumario} title="Sumário" aria-label="Sumário" onClick={() => setVerSumario((v) => !v)}>☰</button>}
              <button className="btn" title="Recolher todos os tópicos" aria-label="Recolher todos os tópicos" onClick={() => abrirTodos(caixa.current, false)}>⊟</button>
              <button className="btn" title="Abrir todos os tópicos" aria-label="Abrir todos os tópicos" onClick={() => abrirTodos(caixa.current, true)}>⊞</button>
            </div>
            {verSumario && <Sumario itens={sumario} onIr={irPara} />}
            {dados.ficha && <Infobox ficha={dados.ficha} slugFoto={dados.fotoSlug} temFoto={dados.temFoto} fechada compacta />}
            <BlocosSecoes key={dados.slug} blocks={dados.blocks} q={qp} />
          </>
        )}
      </div>
    </div>
  );
}
