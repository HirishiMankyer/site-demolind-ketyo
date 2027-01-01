'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Block, Runs } from './Blocks';
import { secoesDe } from '../lib/secoes';
import { BlocosSecoes, Sumario, itensDoSumario, abrirAte, abrirTodos } from './Secoes';
import { alvoDaBusca, normCmp, rolarAteTrecho } from '../lib/textoBusca';


// ---------- modo livro: folhas medidas, como nos capítulos da Biblioteca ----------
// Cada bloco vira uma "unidade" (itens de lista separados, para poderem cair em folhas diferentes).
// As alturas são medidas de verdade numa cópia escondida; parágrafos longos são divididos entre folhas.
const FOLHA = { w: 620, h: Math.round(620 * 1.414), m: { top: 56, right: 58, bottom: 60, left: 58 } };

function unidades(blocks) {
  const out = []; let num = 0, ultimoOrd = false;
  for (const b of blocks) {
    if (b.kind === 'li') {
      num = ultimoOrd && b.ordered ? num + 1 : 1; ultimoOrd = !!b.ordered;
      out.push({ tipo: 'li', b, orig: b, start: num });
    } else { ultimoOrd = false; num = 0; out.push({ tipo: 'bloco', b, orig: b }); }
  }
  return out;
}
const textoU = (u) => (u.runs || u.b.runs || []).map((r) => r.t || '').join('') || u.b.text || '';
const sheetText = (s) => s.map((u) => (u.b.kind === 'table' ? JSON.stringify(u.b.rows) : textoU(u))).join(' ').toLowerCase();

function cortarRuns(runs, n) {
  const a = [], b = []; let c = 0;
  for (const r of runs) {
    const t = r.t || '';
    if (c + t.length <= n) a.push(r); else if (c >= n) b.push(r);
    else { a.push({ ...r, t: t.slice(0, n - c) }); b.push({ ...r, t: t.slice(n - c) }); }
    c += t.length;
  }
  return [a, b];
}
const escHtml = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const htmlRuns = (runs) => runs.map((r) => { let h = escHtml(r.t || ''); if (r.b) h = `<strong>${h}</strong>`; if (r.i) h = `<em>${h}</em>`; return r.link ? `<a class="wl">${h}</a>` : `<span>${h}</span>`; }).join('');

function Unidade({ u, q }) {
  if (u.tipo === 'li') {
    const Tag = u.b.ordered ? 'ol' : 'ul';
    return <Tag className="dk-ul" start={u.b.ordered ? u.start : undefined}><li style={{ marginLeft: (u.b.level || 0) * 22 }}><Runs runs={u.b.runs} q={q} /></li></Tag>;
  }
  if (u.runs) return <p className={`dk-p ${u.cont ? 'parte-b' : ''} ${u.segue ? 'parte-a' : ''}`} style={u.b.align === 'center' ? { textAlign: 'center' } : undefined}><Runs runs={u.runs} q={q} /></p>;
  return <Block b={u.b} q={q} />;
}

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
  const medidor = useRef(null), copia = useRef(null);
  const [largura, setLargura] = useState(0);
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setLargura(el.clientWidth)); ro.observe(el); setLargura(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const celular = largura > 0 && largura < 700;
  const step = two && !celular ? 2 : 1;
  const slot = step === 2 ? Math.floor((largura - 24) / 2) : Math.min(largura, 760);
  // no PC a folha tem tamanho fixo e é reduzida para caber; no celular ela ocupa a largura e o texto fica no tamanho normal
  const geo = useMemo(() => {
    if (!celular) return { ...FOLHA, escala: Math.min(1, slot / FOLHA.w) };
    const w = Math.max(280, slot), f = w / FOLHA.w;
    return { w, h: Math.round(w * 1.414), m: { top: 30, right: 20, bottom: 36, left: 20 }, escala: 1, f };
  }, [celular, slot]);
  const units = useMemo(() => unidades(blocks), [blocks]);
  const [sheets, setSheets] = useState(null);
  useLayoutEffect(() => {
    if (mode !== 'livro' || !largura) return;
    let cancelado = false;
    const paginar = () => {
      const cop = copia.current, med = medidor.current; if (!cop || !med || cancelado) return;
      const cw = geo.w - geo.m.left - geo.m.right, ch = geo.h - geo.m.top - geo.m.bottom;
      cop.style.width = cw + 'px'; med.style.width = cw + 'px';
      const alturas = [...cop.children].map((el) => el.getBoundingClientRect().height);
      const medirP = (u, runs, cls) => {
        med.innerHTML = `<div style="display:flow-root"><p class="dk-p ${cls}" style="${u.b.align === 'center' ? 'text-align:center' : ''}">${htmlRuns(runs)}</p></div>`;
        return med.firstChild.getBoundingClientRect().height;
      };
      const folhas = []; let atual = [], usado = 0;
      const nova = () => { if (atual.length) folhas.push(atual); atual = []; usado = 0; };
      units.forEach((u, i) => {
        let h = alturas[i] || 0;
        const titulo = /^h\d$/.test(u.b.kind);
        // título não fica sozinho no pé da folha: precisa caber junto com um pedaço do que vem depois
        const junto = titulo && units[i + 1] ? Math.min(alturas[i + 1] || 0, 90) : 0;
        if (usado + h + junto <= ch + 0.5) { atual.push(u); usado += h; return; }
        const divisivel = u.tipo === 'bloco' && u.b.kind === 'p' && (u.b.runs || []).length && textoU(u).length > 80;
        let resto = u, cont = false;
        for (let guarda = 0; guarda < 100; guarda++) {
          const sobra = ch - usado;
          if (divisivel && sobra > 60) {
            const runs = resto.runs || resto.b.runs;
            const txt = runs.map((r) => r.t || '').join('');
            const espacos = [...txt.matchAll(/\s+/g)].map((m) => m.index).filter((x) => x > 0);
            let lo = 0, hi = espacos.length - 1, melhor = -1;
            while (lo <= hi) { const mid = (lo + hi) >> 1; const [pa] = cortarRuns(runs, espacos[mid]); if (medirP(u, pa, `parte-a ${cont ? 'parte-b' : ''}`) <= sobra) { melhor = mid; lo = mid + 1; } else hi = mid - 1; }
            if (melhor >= 0) {
              const [pa, pb] = cortarRuns(runs, espacos[melhor]);
              atual.push({ ...u, runs: pa, cont, segue: true }); nova();
              const rb = pb.map((r, k) => (k === 0 ? { ...r, t: (r.t || '').replace(/^\s+/, '') } : r));
              resto = { ...u, runs: rb, cont: true }; cont = true;
              const hr = medirP(u, rb, 'parte-b');
              if (hr <= ch + 0.5) { atual.push(resto); usado = hr; return; }
              continue;
            }
          }
          if (atual.length) { nova(); if ((cont ? medirP(u, resto.runs, 'parte-b') : h) <= ch + 0.5) { atual.push(resto); usado = cont ? medirP(u, resto.runs, 'parte-b') : h; return; } continue; }
          atual.push(resto); usado += h; return; // maior que uma folha inteira
        }
      });
      nova();
      med.innerHTML = '';
      if (!cancelado) setSheets(folhas.length ? folhas : [[]]);
    };
    setSheets(null);
    const t = setTimeout(() => (document.fonts?.ready ? document.fonts.ready.then(paginar) : paginar()), 30);
    return () => { cancelado = true; clearTimeout(t); };
  }, [mode, largura, step, geo, units]);
  const nSheets = sheets?.length || 0;
  // no modo livro só as folhas à vista existem na tela, então cada Seção leva o próprio número (01, 02…)
  const numSecao = useMemo(() => { const m = new Map(); let n = 0; for (const b of blocks) if (b.kind === 'h1') m.set(b, ++n); return m; }, [blocks]);
  // sumário: Seções, Nomes, Tópicos e Subnomes, cada um no seu nível; no modo livro, cada item sabe em que folha está
  const sumario = useMemo(() => itensDoSumario(blocks).map((t) => ({ ...t, sheet: sheets ? sheets.findIndex((s) => s.some((x) => x.orig === t.b)) : -1 })), [blocks, sheets]);
  const irPara = (t) => {
    if (mode === 'livro') { if (t.sheet >= 0) go(t.sheet); return; }
    const el = [...(art.current?.querySelectorAll('[id]') || [])].find((x) => x.id === t.id && x.textContent.trim() === t.texto.trim()) || document.getElementById(t.id);
    if (!el) return;
    abrirAte(el);
    el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  // ---------- progresso de leitura (só para quem entrou na conta) ----------
  const art = useRef(null);
  const { lista: secs, deBloco } = useMemo(() => secoesDe(blocks), [blocks]);
  const blocoSec = useMemo(() => new Map(blocks.map((b, i) => [b, deBloco[i]])), [blocks, deBloco]);
  const [lidas, setLidas] = useState(() => new Set(leitura?.lidas || []));
  const vis = useRef(() => []);
  vis.current = () => {
    if (mode === 'livro') {
      const ids = new Set();
      for (const sh of (sheets || []).slice(start, start + step)) for (const u of sh) { const id = blocoSec.get(u.orig); if (id) ids.add(id); }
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
      if (!sheets?.length) return null;
      const fim = Math.min(start + step, sheets.length);
      const vistas = new Set();
      for (const sh of sheets.slice(0, fim)) for (const u of sh) { const id = blocoSec.get(u.orig); if (id) vistas.add(id); }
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
    if (mode === 'livro') { if (nSheets) go(Math.min(nSheets - 1, Math.floor((pct / 100) * nSheets))); return; }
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

  const start = step === 2 ? Math.floor(idx / 2) * 2 : idx;
  const go = (i) => setIdx(Math.max(0, Math.min(Math.max(0, nSheets - 1), i)));
  useEffect(() => { if (nSheets && idx > nSheets - 1) setIdx(nSheets - 1); }, [nSheets, idx]);
  // setas do teclado viram a página (como nos capítulos)
  useEffect(() => {
    if (mode !== 'livro') return;
    const tecla = (e) => { if (e.target.closest?.('input, textarea, select')) return; if (e.key === 'ArrowRight') go(start + step); if (e.key === 'ArrowLeft') go(start - step); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });
  // no celular, arrastar para o lado também vira a página
  const toque = useRef(null);
  const tocou = (e) => { const t = e.touches[0]; toque.current = { x: t.clientX, y: t.clientY }; };
  const soltou = (e) => {
    const a = toque.current; toque.current = null; if (!a) return;
    const t = e.changedTouches[0], dx = t.clientX - a.x, dy = t.clientY - a.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? start + step : start - step);
  };
  // no modo livro, virar a página também conta
  useEffect(() => { if (leitura?.ativo) { const m = medir.current(); if (m && m.p > pct) setPct(m.p); } }, [start, mode, nSheets]); // eslint-disable-line
  useEffect(() => { // envia o avanço do modo livro (o efeito acima só escuta a rolagem)
    if (!leitura?.ativo || mode !== 'livro' || !nSheets) return;
    const m = medir.current(); if (!m) return;
    fetch('/api/leitura', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug, versao: leitura.versao, progresso: m.p, secoes: m.secoes, total: secs.length || 1, ultima: null, segundos: 0 }) }).catch(() => {});
  }, [start, mode, nSheets]); // eslint-disable-line
  // veio de uma busca (?t=…&q=…): abre na página do trecho e marca a palavra
  const alvo = useRef(undefined);
  useEffect(() => { alvo.current = alvoDaBusca(); if (alvo.current) setQ(alvo.current.q); }, []);
  useEffect(() => {
    const a = alvo.current; if (!a) return;
    if (mode === 'livro') {
      if (!sheets?.length) return;
      const nt = normCmp(a.t), nq = normCmp(a.q);
      let i = sheets.findIndex((s) => normCmp(sheetText(s)).includes(nt)); if (i < 0) i = sheets.findIndex((s) => normCmp(sheetText(s)).includes(nq));
      if (i >= 0) { go(i); setTimeout(() => rolarAteTrecho(box.current, a), 250); }
      alvo.current = null;
    } else { const t = setTimeout(() => { rolarAteTrecho(box.current, a); alvo.current = null; }, 300); return () => clearTimeout(t); }
  }, [mode, sheets]); // eslint-disable-line
  const findQ = () => {
    if (!q) return;
    const ql = q.toLowerCase();
    if (mode === 'livro' && sheets) {
      const from = sheets.findIndex((s, i) => i > start + step - 1 && sheetText(s).includes(ql));
      const any = from >= 0 ? from : sheets.findIndex((s) => sheetText(s).includes(ql));
      if (any >= 0) go(any);
    } else {
      const el = [...(box.current?.querySelectorAll('mark') || [])][0];
      if (el) { abrirAte(el); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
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
      {mode === 'pagina' && (
        <div className="row dk-dobras">
          <button className="btn" onClick={() => abrirTodos(art.current, false)}>Recolher tudo</button>
          <button className="btn" onClick={() => abrirTodos(art.current, true)}>Abrir tudo</button>
        </div>
      )}
      {leitura?.ativo && (
        <div className="progresso" title="Até onde você já leu esta página. Fica salvo na sua conta; recomeça quando a wiki é atualizada.">
          <div className="barra"><span style={{ width: pct + '%' }} /></div>
          <span className="small">{pct === 100 ? 'Lida inteira' : `Você leu ${pct}%`}</span>
          {pct > 0 && pct < 100 && <button className="btn" onClick={continuar}>Continuar de onde parei</button>}
        </div>
      )}

      {/* cópia escondida de cada bloco, usada só para medir na paginação do modo livro */}
      {mode === 'livro' && (
        <div aria-hidden="true" className="fiel-folha wiki-folha" style={{ position: 'absolute', left: -99999, top: 0, visibility: 'hidden', pointerEvents: 'none', height: 'auto', padding: 0, transform: 'none' }}>
          <div ref={copia}>{units.map((u, i) => <div key={i} style={{ display: 'flow-root' }}><Unidade u={u} q="" /></div>)}</div>
          <div ref={medidor} />
        </div>
      )}
      <Sumario itens={sumario} onIr={irPara} ativo={mode === 'livro' ? (t) => t.sheet >= start && t.sheet < start + step : undefined} />
      {mode === 'pagina' ? (
        <article ref={art}><BlocosSecoes blocks={blocks} q={q} /></article>
      ) : (
        <>
          <div className="fiel-livro" onTouchStart={tocou} onTouchEnd={soltou}>
            {!sheets && <p className="small muted" style={{ padding: 20 }}>Montando as páginas…</p>}
            {sheets && (
              <div className="fiel-dupla" style={{ gap: step === 2 ? 24 : 0 }}>
                {sheets.slice(start, start + step).map((sh, k) => (
                  <div key={start + k} className="fiel-moldura" style={{ width: geo.w * geo.escala, height: geo.h * geo.escala }}>
                    <div className="fiel-folha wiki-folha" style={{ width: geo.w, height: geo.h, padding: `${geo.m.top}px ${geo.m.right}px ${geo.m.bottom}px ${geo.m.left}px`, transform: geo.escala !== 1 ? `scale(${geo.escala})` : undefined }}>
                      {sh.map((u, i) => <div key={i} style={{ display: 'flow-root', counterSet: numSecao.has(u.orig) ? `secao ${numSecao.get(u.orig) - 1}` : undefined }}><Unidade u={u} q={q} /></div>)}
                    </div>
                    <div className="fiel-num">{start + k + 1}</div>
                  </div>
                ))}
              </div>
            )}
            {sheets && (
              <div className="bookbar">
                <span className="small" style={{ fontWeight: 600 }}>{step === 2 ? `Páginas ${start + 1}–${Math.min(start + 2, nSheets)} / ${nSheets}` : `Página ${start + 1} / ${nSheets}`}</span>
                <div className="spacer" />
                {!celular && <><button className="btn" aria-pressed={!two} onClick={() => setTwo(false)}>Uma página</button><button className="btn" aria-pressed={two} onClick={() => setTwo(true)}>Duas páginas</button></>}
                <button className="btn" aria-label="Voltar" onClick={() => go(start - step)}>‹</button>
                <button className="btn" aria-label="Avançar" onClick={() => go(start + step)}>›</button>
              </div>
            )}
          </div>
        </>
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
