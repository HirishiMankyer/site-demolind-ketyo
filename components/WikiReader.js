'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Blocks, anchor } from './Blocks';
import { secoesDe } from '../lib/secoes';
import { alvoDaBusca, normCmp, rolarAteTrecho } from '../lib/textoBusca';


function weight(b) {
  if (b.kind === 'h1') return 260;
  if (b.kind === 'h2' || b.kind === 'h3') return 180;
  if (b.kind === 'table') return 120 + b.rows.length * 90;
  if (b.kind === 'li') return 70 + b.text.length;
  return 40 + b.text.length;
}

function paginate(blocks, BUDGET) {
  const sheets = [[]]; let used = 0;
  blocks.forEach((b, i) => {
    const w = weight(b);
    const isHead = /^h\d$/.test(b.kind);
    const nextW = isHead && blocks[i + 1] ? Math.min(weight(blocks[i + 1]), 400) : 0;
    if (sheets[sheets.length - 1].length && used + w + nextW > BUDGET) { sheets.push([]); used = 0; }
    sheets[sheets.length - 1].push(b); used += w;
  });
  return sheets;
}

const sheetText = (s) => s.map((b) => b.text || '').join(' ').toLowerCase();

export default function WikiReader({ slug, blocks, previews, leitura, chaveModo = 'dk-modo', modoPadrao = 'pagina' }) {
  const [mode, setMode] = useState(modoPadrao);
  const [two, setTwo] = useState(true);
  const [idx, setIdx] = useState(0);
  const [q, setQ] = useState('');
  const [pv, setPv] = useState(null);
  useEffect(() => { // dk-pv-fora: a prévia some ao tocar fora, rolar ou apertar Esc (no celular ela não some sozinha)
    if (!pv) return;
    const fora = (e) => { if (!e.target.closest?.('.wl, .prev-wiki')) setPv(null); };
    const fim = () => setPv(null); const esc = (e) => e.key === 'Escape' && setPv(null);
    document.addEventListener('pointerdown', fora, true); window.addEventListener('scroll', fim, true); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', fora, true); window.removeEventListener('scroll', fim, true); document.removeEventListener('keydown', esc); };
  }, [pv]);
  const box = useRef(null);
  const sheets = useMemo(() => paginate(blocks, two ? 1150 : 1700), [blocks, two]); // caracteres aproximados por página
  const toc = useMemo(() => blocks.filter((b) => b.kind === 'h1').map((b) => ({ text: b.text, id: anchor(b.text), sheet: sheets.findIndex((s) => s.includes(b)) })), [blocks, sheets]);
  const step = two ? 2 : 1;

  // ---------- progresso de leitura (só para quem entrou na conta) ----------
  const art = useRef(null);
  const { lista: secs, deBloco } = useMemo(() => secoesDe(blocks), [blocks]);
  const blocoSec = useMemo(() => new Map(blocks.map((b, i) => [b, deBloco[i]])), [blocks, deBloco]);
  const [lidas, setLidas] = useState(() => new Set(leitura?.lidas || []));
  const vis = useRef(() => []);
  vis.current = () => {
    if (mode === 'livro') {
      const ids = new Set();
      for (const sh of sheets.slice(start, start + step)) for (const b of sh) { const id = blocoSec.get(b); if (id) ids.add(id); }
      return [...ids];
    }
    const el = art.current; if (!el) return [];
    const H = window.innerHeight, heads = [...el.querySelectorAll('.dk-h1')];
    const box = el.getBoundingClientRect();
    const tops = []; let h = 0;
    for (const sc of secs) tops.push(sc.id === '_inicio' ? box.top : (heads[h++]?.getBoundingClientRect().top ?? box.bottom));
    return secs.filter((sc, i) => { const top = tops[i], bot = i + 1 < tops.length ? tops[i + 1] : box.bottom; return top < H * 0.85 && bot > H * 0.15; }).map((sc) => sc.id);
  };
  // Progresso = até onde a pessoa rolou a página (modo página) ou a página em que está (modo livro).
  // Chegar ao fim conta 100%. Fica o maior valor já alcançado nesta versão da wiki.
  const [pct, setPct] = useState(() => leitura?.progresso || 0);
  const medir = useRef(() => null);
  medir.current = () => {
    if (mode === 'livro') {
      if (!sheets.length) return null;
      const fim = Math.min(start + step, sheets.length);
      const vistas = new Set();
      for (const sh of sheets.slice(0, fim)) for (const b of sh) { const id = blocoSec.get(b); if (id) vistas.add(id); }
      return { p: fim >= sheets.length ? 100 : Math.floor((fim / sheets.length) * 100), secoes: [...vistas] };
    }
    const el = art.current; if (!el) return null;
    const box = el.getBoundingClientRect();
    const H = window.innerHeight;
    if (box.height <= 0) return null;
    const visto = H - box.top;                      // quanto do texto já passou pela tela
    const p = box.bottom <= H + 2 ? 100 : Math.max(0, Math.min(99, Math.floor((visto / box.height) * 100)));
    const heads = [...el.querySelectorAll('.dk-h1')];
    const tops = []; let h = 0;
    for (const sc of secs) tops.push(sc.id === '_inicio' ? box.top : (heads[h++]?.getBoundingClientRect().top ?? box.bottom));
    const secoes = secs.filter((sc, i) => (i + 1 < tops.length ? tops[i + 1] : box.bottom) <= H + 2).map((sc) => sc.id);
    return { p, secoes };
  };
  useEffect(() => {
    if (!leitura?.ativo) return;
    let maior = leitura.progresso || 0, enviado = maior, secoes = new Set(leitura.lidas || []), novas = false, seg = 0, ultima = null;
    const atualizar = () => {
      const m = medir.current(); if (!m) return;
      if (m.p > maior) { maior = m.p; setPct(maior); }
      for (const id of m.secoes) if (!secoes.has(id)) { secoes.add(id); novas = true; ultima = id; }
    };
    const enviar = (fim) => {
      if (maior === enviado && !novas && !seg) return;
      const body = JSON.stringify({ slug, versao: leitura.versao, progresso: maior, secoes: [...secoes], total: secs.length || 1, ultima, segundos: seg });
      enviado = maior; novas = false; seg = 0;
      fetch('/api/leitura', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: !!fim }).catch(() => {});
    };
    atualizar();
    window.addEventListener('scroll', atualizar, { passive: true });
    window.addEventListener('resize', atualizar);
    const relogio = setInterval(() => { if (document.visibilityState === 'visible') seg += 1; }, 1000);
    const envio = setInterval(() => { if (maior !== enviado || novas) enviar(); }, 3000);
    const sair = () => { if (document.visibilityState === 'hidden') enviar(true); };
    document.addEventListener('visibilitychange', sair);
    const fechar = () => enviar(true);
    window.addEventListener('pagehide', fechar);
    return () => {
      window.removeEventListener('scroll', atualizar); window.removeEventListener('resize', atualizar);
      clearInterval(relogio); clearInterval(envio); document.removeEventListener('visibilitychange', sair); window.removeEventListener('pagehide', fechar);
      enviar(true);
    };
  }, [leitura?.ativo, leitura?.versao, slug, secs]); // eslint-disable-line
  const continuar = () => {
    if (mode === 'livro') { go(Math.min(sheets.length - 1, Math.floor((pct / 100) * sheets.length))); return; }
    const el = art.current; if (!el) return;
    const box = el.getBoundingClientRect();
    window.scrollTo({ top: window.scrollY + box.top + (pct / 100) * box.height - window.innerHeight * 0.9, behavior: 'smooth' });
  };


  useEffect(() => {
    try {
      const m = localStorage.getItem(chaveModo); if (m === 'livro' || m === 'pagina') setMode(m);
      const t = localStorage.getItem('dk-duas'); if (t) setTwo(t === '1'); else setTwo(window.innerWidth > 900);
      const s = Number(localStorage.getItem('dk-marca-' + slug)); if (s > 0) setIdx(s);
    } catch {}
  }, [slug]);
  useEffect(() => { try { localStorage.setItem(chaveModo, mode); localStorage.setItem('dk-duas', two ? '1' : '0'); } catch {} }, [mode, two]);
  useEffect(() => { try { localStorage.setItem('dk-marca-' + slug, String(idx)); } catch {} }, [idx, slug]);

  const start = two ? Math.floor(idx / 2) * 2 : idx;
  const go = (i) => setIdx(Math.max(0, Math.min(sheets.length - 1, i)));
  // no modo livro, virar a página também conta
  useEffect(() => { if (leitura?.ativo) { const m = medir.current(); if (m && m.p > pct) setPct(m.p); } }, [start, mode]); // eslint-disable-line
  useEffect(() => { // envia o avanço do modo livro (o efeito acima só escuta a rolagem)
    if (!leitura?.ativo || mode !== 'livro') return;
    const m = medir.current(); if (!m) return;
    fetch('/api/leitura', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug, versao: leitura.versao, progresso: m.p, secoes: m.secoes, total: secs.length || 1, ultima: null, segundos: 0 }) }).catch(() => {});
  }, [start, mode]); // eslint-disable-line
  // veio de uma busca (?t=…&q=…): abre na página do trecho e marca a palavra
  const alvo = useRef(undefined);
  useEffect(() => { alvo.current = alvoDaBusca(); if (alvo.current) setQ(alvo.current.q); }, []);
  useEffect(() => {
    const a = alvo.current; if (!a) return;
    if (mode === 'livro') {
      if (!sheets.length) return;
      const nt = normCmp(a.t), nq = normCmp(a.q);
      let i = sheets.findIndex((s) => normCmp(sheetText(s)).includes(nt)); if (i < 0) i = sheets.findIndex((s) => normCmp(sheetText(s)).includes(nq));
      if (i >= 0) { go(i); setTimeout(() => rolarAteTrecho(box.current, a), 250); }
      alvo.current = null;
    } else { const t = setTimeout(() => { rolarAteTrecho(box.current, a); alvo.current = null; }, 300); return () => clearTimeout(t); }
  }, [mode, sheets]); // eslint-disable-line
  const findQ = () => {
    if (!q) return;
    const ql = q.toLowerCase();
    if (mode === 'livro') {
      const from = sheets.findIndex((s, i) => i > start + step - 1 && sheetText(s).includes(ql));
      const any = from >= 0 ? from : sheets.findIndex((s) => sheetText(s).includes(ql));
      if (any >= 0) go(any);
    } else {
      const el = [...(box.current?.querySelectorAll('mark') || [])][0];
      if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  };

  const over = (e) => {
    const a = e.target.closest && e.target.closest('.wl');
    if (!a) { if (pv) setPv(null); return; }
    const d = previews[a.dataset.slug];
    if (!d) return;
    const r = a.getBoundingClientRect();
    const x = Math.min(r.left, window.innerWidth - 340), y = r.bottom + 8 + 160 > window.innerHeight ? r.top - 150 : r.bottom + 8;
    setPv({ ...d, x: Math.max(8, x), y });
  };

  return (
    <div ref={box} onMouseOver={over} onMouseLeave={() => setPv(null)}>
      <div className="bookbar" style={{ marginTop: 0, marginBottom: 16 }}>
        <button className="btn" aria-pressed={mode === 'pagina'} onClick={() => setMode('pagina')}>Modo página</button>
        <button className="btn" aria-pressed={mode === 'livro'} onClick={() => setMode('livro')}>Modo livro</button>
        <div className="spacer" />
        <label className="small muted" htmlFor="busca-pagina">Buscar nesta página</label>
        <input id="busca-pagina" className="search" style={{ width: 200 }} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && findQ()} placeholder="Ex.: Preceito" />
        <button className="btn" onClick={findQ}>Buscar</button>
      </div>
      {leitura?.ativo && (
        <div className="progresso" title="Até onde você já leu esta página. Fica salvo na sua conta; recomeça quando a wiki é atualizada.">
          <div className="barra"><span style={{ width: pct + '%' }} /></div>
          <span className="small">{pct === 100 ? 'Lida inteira' : `Você leu ${pct}%`}</span>
          {pct > 0 && pct < 100 && <button className="btn" onClick={continuar}>Continuar de onde parei</button>}
        </div>
      )}

      {mode === 'pagina' ? (
        <article ref={art}><Blocks blocks={blocks} q={q} /></article>
      ) : (
        <div className="layout">
          <nav className="side tree small" aria-label="Sumário">
            {toc.length > 0 && <div className="muted">Sumário</div>}
            {toc.map((t) => (
              <a key={t.id} href="#" className={t.sheet >= start && t.sheet < start + step ? 'on' : ''} onClick={(e) => { e.preventDefault(); go(t.sheet); }}>{t.text}</a>
            ))}
            <p className="muted" style={{ marginTop: 12, lineHeight: 1.5 }}>Marcador: página {start + 1}</p>
          </nav>
          <div className="main book">
            <div className="sheets" style={{ maxWidth: two ? 1000 : 560 }}>
              {sheets.slice(start, start + step).map((s, i) => (
                <div key={start + i} className="sheet" style={two && i === 1 ? { borderLeft: 0 } : undefined}>
                  <Blocks blocks={s} q={q} />
                  <div className="num">{start + i + 1}</div>
                </div>
              ))}
            </div>
            <div className="bookbar">
              <span className="small" style={{ fontWeight: 600 }}>
                {two ? `Páginas ${start + 1}–${Math.min(start + 2, sheets.length)} / ${sheets.length}` : `Página ${start + 1} / ${sheets.length}`}
              </span>
              <div className="spacer" />
              <button className="btn" aria-pressed={!two} onClick={() => setTwo(false)}>Uma página</button>
              <button className="btn" aria-pressed={two} onClick={() => setTwo(true)}>Duas páginas</button>
              <button className="btn" aria-label="Voltar" onClick={() => go(start - step)}>‹</button>
              <button className="btn" aria-label="Avançar" onClick={() => go(start + step)}>›</button>
            </div>
          </div>
        </div>
      )}

      {pv && (
        <div className="preview" style={{ left: pv.x, top: pv.y }} role="tooltip">
          <b>{pv.name}</b>
          <span className="muted">{pv.summary}</span>
        </div>
      )}
    </div>
  );
}
