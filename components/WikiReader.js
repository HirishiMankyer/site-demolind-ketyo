'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Blocks, anchor } from './Blocks';
import { secoesDe, segundosMinimos } from '../lib/secoes';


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
  // tempo já passado em cada seção fica guardado neste aparelho, para não recomeçar do zero ao voltar
  const chaveTempo = `dk-tempo-${slug}-${leitura?.versao || 0}`;
  const [tempoVisto, setTempoVisto] = useState({});
  useEffect(() => {
    if (!leitura?.ativo || !secs.length) return;
    let tempo = {};
    try { tempo = JSON.parse(localStorage.getItem(chaveTempo) || '{}') || {}; } catch {}
    setTempoVisto({ ...tempo });
    let pendente = 0, novas = false, ultima = null, ativoEm = Date.now(), seg = 0;
    const lidasAgora = new Set(leitura.lidas || []);
    // seções que já passaram do tempo mínimo em visitas anteriores
    for (const sc of secs) if (!lidasAgora.has(sc.id) && (tempo[sc.id] || 0) >= segundosMinimos(sc)) { lidasAgora.add(sc.id); novas = true; }
    if (novas) setLidas(new Set(lidasAgora));
    const mexeu = () => { ativoEm = Date.now(); };
    const evs = ['scroll', 'mousemove', 'keydown', 'touchstart', 'touchmove', 'wheel', 'click'];
    evs.forEach((e) => window.addEventListener(e, mexeu, { passive: true }));
    const guardar = () => { try { localStorage.setItem(chaveTempo, JSON.stringify(tempo)); } catch {} };
    const enviar = (fim) => {
      if (!pendente && !novas) return;
      const body = JSON.stringify({ slug, versao: leitura.versao, secoes: [...lidasAgora], total: secs.length, ultima, segundos: pendente });
      pendente = 0; novas = false;
      fetch('/api/leitura', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: !!fim }).catch(() => {});
    };
    if (novas) enviar();
    const tick = setInterval(() => {
      // conta enquanto a aba está aberta e a pessoa mexeu na página nos últimos 5 minutos
      if (document.visibilityState !== 'visible' || Date.now() - ativoEm > 300000) return;
      const ids = vis.current();
      if (!ids.length) return;
      pendente += 1; ultima = ids[0]; seg += 1;
      for (const id of ids) {
        tempo[id] = (tempo[id] || 0) + Math.min(1, 2 / ids.length);
        const sc = secs.find((x) => x.id === id);
        if (sc && !lidasAgora.has(id) && tempo[id] >= segundosMinimos(sc)) { lidasAgora.add(id); novas = true; setLidas(new Set(lidasAgora)); }
      }
      setTempoVisto({ ...tempo });
      if (seg % 5 === 0) guardar();
      if (novas) enviar();
    }, 1000);
    const envio = setInterval(() => enviar(), 10000);
    const sair = () => { if (document.visibilityState === 'hidden') { guardar(); enviar(true); } };
    document.addEventListener('visibilitychange', sair);
    const fechar = () => { guardar(); enviar(true); };
    window.addEventListener('pagehide', fechar);
    return () => { clearInterval(tick); clearInterval(envio); document.removeEventListener('visibilitychange', sair); window.removeEventListener('pagehide', fechar); evs.forEach((e) => window.removeEventListener(e, mexeu)); guardar(); enviar(true); };
  }, [leitura?.ativo, leitura?.versao, slug, secs, chaveTempo]);
  // porcentagem pelo tamanho das seções, contando também a parte já lida de cada uma
  const pct = useMemo(() => {
    if (!secs.length) return 0;
    let total = 0, lido = 0;
    for (const sc of secs) {
      const peso = Math.max(1, sc.palavras);
      total += peso;
      lido += peso * (lidas.has(sc.id) ? 1 : Math.min(0.99, (tempoVisto[sc.id] || 0) / segundosMinimos(sc)));
    }
    const p = Math.floor((lido / total) * 100);
    return secs.every((sc) => lidas.has(sc.id)) ? 100 : Math.min(99, p);
  }, [secs, lidas, tempoVisto]);
  const continuar = () => {
    const alvo = secs.find((x) => !lidas.has(x.id));
    if (!alvo) return;
    if (mode === 'livro') { const i = blocks.findIndex((b, k) => deBloco[k] === alvo.id); go(sheets.findIndex((sh) => sh.includes(blocks[i]))); return; }
    if (alvo.id === '_inicio') { art.current?.scrollIntoView({ behavior: 'smooth' }); return; }
    const heads = [...(art.current?.querySelectorAll('.dk-h1') || [])];
    const n = secs.filter((x) => x.id !== '_inicio').findIndex((x) => x.id === alvo.id);
    heads[n]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
      {leitura?.ativo && secs.length > 0 && (
        <div className="progresso" title="Seu progresso de leitura nesta página fica salvo na sua conta.">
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
