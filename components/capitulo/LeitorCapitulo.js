'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Bloco, estiloParagrafo } from './Fiel';
import { alvoDaBusca, normCmp, rolarAteTrecho } from '../../lib/textoBusca';

// Leitor dos capítulos revisados: modo página (texto corrido) e modo livro (folhas como no Word).
// No PC, as folhas têm o tamanho e as margens do Word, reduzidas para caber na tela.
// No celular, o texto fica no tamanho normal e é repaginado na largura da tela.

const ler = (k, p) => { try { const v = localStorage.getItem(k); return v === null ? p : v; } catch { return p; } };
const gravar = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

// corta os runs de um parágrafo no caractere n (para dividir um parágrafo entre duas folhas)
function cortarRuns(runs, n) {
  const a = [], b = [];
  let c = 0;
  for (const r of runs) {
    if (r.img || r.t === undefined) { (c < n ? a : b).push(r); continue; }
    if (c + r.t.length <= n) a.push(r);
    else if (c >= n) b.push(r);
    else { a.push({ ...r, t: r.t.slice(0, n - c) }); b.push({ ...r, t: r.t.slice(n - c) }); }
    c += r.t.length;
  }
  return [a, b];
}
const textoDe = (runs) => runs.map((r) => r.t || '').join('');

export default function LeitorCapitulo({ secoes, midiaUrl, chave, previews = {}, onProgresso }) {
  const [modo, setModo] = useState('livro');
  const [duas, setDuas] = useState(true);
  const [idx, setIdx] = useState(0);
  const [q, setQ] = useState('');
  const [folhas, setFolhas] = useState(null);
  const [largura, setLargura] = useState(0);
  const [pv, setPv] = useState(null);
  useEffect(() => { // dk-pv-fora: a prévia some ao tocar fora, rolar ou apertar Esc (no celular ela não some sozinha)
    if (!pv) return;
    const fora = (e) => { if (!e.target.closest?.('.wl, .prev-wiki')) setPv(null); };
    const fim = () => setPv(null); const esc = (e) => e.key === 'Escape' && setPv(null);
    document.addEventListener('pointerdown', fora, true); window.addEventListener('scroll', fim, true); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', fora, true); window.removeEventListener('scroll', fim, true); document.removeEventListener('keydown', esc); };
  }, [pv]);
  const caixa = useRef(null);
  const medidor = useRef(null);
  const midia = useCallback((rid) => midiaUrl(rid), [midiaUrl]);

  useEffect(() => {
    setModo(ler('dk-modo-cap', 'livro'));
    const d = ler('dk-duas', null); setDuas(d === null ? window.innerWidth > 1100 : d === '1');
    setIdx(Number(ler('dk-marca-' + chave, 0)) || 0);
  }, [chave]);
  useEffect(() => { gravar('dk-modo-cap', modo); gravar('dk-duas', duas ? '1' : '0'); }, [modo, duas]);
  useEffect(() => { gravar('dk-marca-' + chave, String(idx)); }, [idx, chave]);

  useLayoutEffect(() => {
    const el = caixa.current; if (!el) return;
    const ro = new ResizeObserver(() => setLargura(el.clientWidth));
    ro.observe(el); setLargura(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const celular = largura > 0 && largura < 700;
  const porVez = duas && !celular ? 2 : 1;
  // largura de cada folha na tela
  const slot = porVez === 2 ? Math.floor((largura - 24) / 2) : Math.min(largura, 860);

  // ---------- paginação medida ----------
  // Cada seção do Word tem seu tamanho de folha e margens. Quebras de página e seções sempre começam folha nova.
  const geometria = useCallback((s) => {
    if (!celular) return { escala: Math.min(1, slot / s.largura), w: s.largura, h: s.altura, m: s.margens, reflow: false };
    const f = slot / s.largura;
    const m = { top: s.margens.top * f, right: s.margens.right * f, bottom: s.margens.bottom * f, left: s.margens.left * f };
    return { escala: 1, w: slot, h: s.altura * f, m, reflow: true };
  }, [celular, slot]);

  useLayoutEffect(() => {
    if (modo !== 'livro' || !largura) return;
    let cancelado = false;
    const paginar = () => {
      const med = medidor.current; if (!med || cancelado) return;
      const resultado = [];
      for (const s of secoes) {
        const g = geometria(s);
        const cw = g.w - g.m.left - g.m.right, ch = g.h - g.m.top - g.m.bottom;
        med.style.width = cw + 'px';
        const caixaMed = () => { med.innerHTML = ''; const d = document.createElement('div'); d.style.display = 'flow-root'; med.appendChild(d); return d; };
        // parágrafo de texto: monta o HTML direto (rápido e permite medir pedaços)
        const medirP = (b, opc) => {
          const d = caixaMed();
          const p = document.createElement('p');
          Object.assign(p.style, toCss(estiloParagrafo(b, opc)));
          p.innerHTML = b.vazio ? '&nbsp;' : htmlRuns(b.runs);
          d.appendChild(p);
          return d.getBoundingClientRect().height;
        };
        // tabelas e imagens: usa a cópia escondida do bloco
        const medirCopia = (b) => {
          const d = caixaMed();
          const fonte = document.querySelector(`[data-med="${b.__id}"]`);
          if (fonte) d.innerHTML = fonte.innerHTML;
          return d.getBoundingClientRect().height;
        };
        const temImg = (b) => b.k === 'p' && b.runs.some((r) => r.img);
        const medirBloco = (b, opc) => (b.k === 'p' && !temImg(b) ? medirP(b, opc) : medirCopia(b));
        const divisivel = (b) => b.k === 'p' && !b.vazio && !temImg(b) && (b.texto || '').length > 60;
        let folha = { secao: s, g, itens: [] }, usado = 0;
        const nova = () => { if (folha.itens.length) resultado.push(folha); folha = { secao: s, g, itens: [] }; usado = 0; };
        for (const b0 of s.blocos) {
          if (b0.k === 'quebra') { nova(); continue; }
          let atual = b0, opc;
          for (let guarda = 0; guarda < 200; guarda++) {
            const h = medirBloco(atual, opc);
            if (usado + h <= ch + 0.5) { folha.itens.push({ b: atual, opc }); usado += h; break; }
            const sobra = ch - usado;
            const linhaPx = (atual.pt || 11) * 1.333 * 1.3;
            if (divisivel(atual) && sobra > linhaPx * 1.5) {
              // maior pedaço do parágrafo que ainda cabe nesta folha
              const txt = textoDe(atual.runs);
              const espacos = [...txt.matchAll(/\s+/g)].map((m) => m.index).filter((i) => i > 0);
              let lo = 0, hi = espacos.length - 1, melhor = -1;
              while (lo <= hi) {
                const mid = (lo + hi) >> 1;
                const [pa] = cortarRuns(atual.runs, espacos[mid]);
                if (medirP({ ...atual, runs: pa }, { ...opc, semDepois: true }) <= sobra) { melhor = mid; lo = mid + 1; } else hi = mid - 1;
              }
              if (melhor >= 0) {
                const [pa, resto] = cortarRuns(atual.runs, espacos[melhor]);
                folha.itens.push({ b: { ...atual, runs: pa, texto: textoDe(pa) }, opc: { ...opc, semDepois: true } });
                nova();
                const rs = resto.map((r, i) => (i === 0 && r.t ? { ...r, t: r.t.replace(/^\s+/, '') } : r));
                atual = { ...atual, runs: rs, texto: textoDe(rs) };
                opc = { semAntes: true, semPrimeira: true };
                continue;
              }
            }
            if (folha.itens.length) { nova(); continue; } // tenta numa folha nova
            folha.itens.push({ b: atual, opc }); usado += h; break; // maior que uma folha inteira
          }
        }
        nova();
      }
      med.innerHTML = '';
      if (!cancelado) setFolhas(resultado);
    };
    setFolhas(null);
    const t = setTimeout(() => (document.fonts?.ready ? document.fonts.ready.then(paginar) : paginar()), 30);
    return () => { cancelado = true; clearTimeout(t); };
  }, [modo, largura, porVez, secoes, geometria]);

  const total = folhas?.length || 0;
  const inicio = porVez === 2 ? Math.floor(idx / 2) * 2 : idx;
  const ir = (i) => setIdx(Math.max(0, Math.min(Math.max(0, total - 1), i)));
  useEffect(() => { if (total && idx > total - 1) setIdx(total - 1); }, [total, idx]);
  useEffect(() => {
    if (modo !== 'livro') return;
    const tecla = (e) => { if (e.target.closest?.('input, textarea')) return; if (e.key === 'ArrowRight') ir(inicio + porVez); if (e.key === 'ArrowLeft') ir(inicio - porVez); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  const sumario = useMemo(() => {
    if (!folhas) return [];
    const out = [];
    folhas.forEach((f, i) => f.itens.forEach(({ b }) => { if (b.nivel === 'h1' && b.texto.trim()) out.push({ t: b.texto.trim(), i }); }));
    return out;
  }, [folhas]);

  // veio de uma busca (?t=…&q=…): abre na folha do trecho e marca a palavra
  const alvo = useRef(undefined);
  useEffect(() => { alvo.current = alvoDaBusca(); if (alvo.current) setQ(alvo.current.q); }, []);
  useEffect(() => {
    const a = alvo.current; if (!a) return;
    if (modo === 'livro') {
      if (!folhas) return;
      const txt = (f) => normCmp(f.itens.map(({ b }) => b.texto || (b.k === 'tabela' ? JSON.stringify(b) : '')).join(' '));
      const nt = normCmp(a.t), nq = normCmp(a.q);
      let i = folhas.findIndex((f) => txt(f).includes(nt)); if (i < 0) i = folhas.findIndex((f) => txt(f).includes(nq));
      if (i >= 0) { ir(i); setTimeout(() => rolarAteTrecho(caixa.current, a), 250); }
      alvo.current = null;
    } else { const t = setTimeout(() => { rolarAteTrecho(caixa.current, a); alvo.current = null; }, 400); return () => clearTimeout(t); }
  }, [modo, folhas]); // eslint-disable-line
  const buscar = () => {
    if (!q) return;
    const ql = q.toLowerCase();
    if (modo === 'livro' && folhas) {
      const tem = (f) => f.itens.some(({ b }) => (b.texto || '').toLowerCase().includes(ql) || (b.k === 'tabela' && JSON.stringify(b).toLowerCase().includes(ql)));
      const depois = folhas.findIndex((f, i) => i >= inicio + porVez && tem(f));
      const qualquer = depois >= 0 ? depois : folhas.findIndex(tem);
      if (qualquer >= 0) ir(qualquer);
    } else caixa.current?.querySelector('mark')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  const sobre = (e) => {
    const a = e.target.closest && e.target.closest('.wl');
    if (!a) { if (pv) setPv(null); return; }
    const d = previews[a.dataset.slug]; if (!d) return;
    const r = a.getBoundingClientRect();
    setPv({ ...d, x: Math.max(8, Math.min(r.left, window.innerWidth - 340)), y: r.bottom + 168 > window.innerHeight ? r.top - 150 : r.bottom + 8 });
  };

  // progresso da leitura (0 a 100): no modo livro, até a folha à vista; no modo página, até onde a tela chegou
  const corrido = useRef(null);
  useEffect(() => {
    if (!onProgresso) return;
    if (modo === 'livro') { if (total) onProgresso(Math.round((Math.min(inicio + porVez, total) / total) * 100)); return; }
    const medir = () => {
      const el = corrido.current; if (!el) return;
      const r = el.getBoundingClientRect();
      const visto = Math.min(r.height, Math.max(0, window.innerHeight - r.top));
      onProgresso(r.height ? Math.round((visto / r.height) * 100) : 0);
    };
    medir();
    window.addEventListener('scroll', medir, { passive: true });
    window.addEventListener('resize', medir);
    return () => { window.removeEventListener('scroll', medir); window.removeEventListener('resize', medir); };
  }, [modo, inicio, porVez, total, onProgresso]);

  // blocos com id para o medidor reaproveitar o HTML
  const comId = useMemo(() => { let n = 0; for (const s of secoes) for (const b of s.blocos) b.__id = n++; return secoes; }, [secoes]);

  return (
    <div ref={caixa} onMouseOver={sobre} onMouseLeave={() => setPv(null)}>
      <div className="bookbar" style={{ marginTop: 0, marginBottom: 14 }}>
        <button className="btn" aria-pressed={modo === 'pagina'} onClick={() => setModo('pagina')}>Modo página</button>
        <button className="btn" aria-pressed={modo === 'livro'} onClick={() => setModo('livro')}>Modo livro</button>
        <div className="spacer" />
        <label className="small muted" htmlFor="busca-cap">Buscar no capítulo</label>
        <input id="busca-cap" className="search" style={{ width: 180 }} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && buscar()} placeholder="Ex.: Elaine" />
        <button className="btn" onClick={buscar}>Buscar</button>
      </div>

      {/* cópia escondida de cada bloco, usada só para medir na paginação */}
      <div aria-hidden="true" style={{ position: 'absolute', left: -99999, top: 0, visibility: 'hidden', pointerEvents: 'none' }}>
        {comId.map((s, si) => {
          const g = geometria(s);
          return (
            <div key={si} style={{ width: g.w - g.m.left - g.m.right }}>
              {s.blocos.map((b) => b.k === 'quebra' ? null : <div key={b.__id} data-med={b.__id}><Bloco b={b} midia={midia} larguraMax={g.w - g.m.left - g.m.right} alturaMax={g.h - g.m.top - g.m.bottom} /></div>)}
            </div>
          );
        })}
        <div ref={medidor} />
      </div>

      {modo === 'pagina' ? (
        <div className="fiel-corrido" ref={corrido}>
          {secoes.map((s, si) => {
            const f = Math.min(1, (largura || s.largura) / s.largura);
            const larg = Math.min(s.largura, largura || s.largura);
            return (
              <div key={si} className="fiel-folha-corrida" style={{ maxWidth: s.largura, padding: `${s.margens.top * f}px ${s.margens.right * f}px ${s.margens.bottom * f}px ${s.margens.left * f}px` }}>
                {s.blocos.map((b, i) => b.k === 'quebra' ? <div key={i} className="fiel-quebra" /> : <div key={i} style={{ display: 'flow-root' }}><Bloco b={b} q={q} midia={midia} larguraMax={larg - (s.margens.left + s.margens.right) * f} /></div>)}
              </div>
            );
          })}
        </div>
      ) : (
        <>
          {sumario.length > 0 && (
            <details className="small" style={{ marginBottom: 10 }}>
              <summary style={{ cursor: 'pointer' }}>Sumário</summary>
              <div className="row" style={{ gap: 6, marginTop: 6 }}>{sumario.map((s) => <button key={s.t + s.i} className="btn" onClick={() => ir(s.i)}>{s.t}</button>)}</div>
            </details>
          )}
          <div className="fiel-livro">
            {!folhas && <p className="small muted" style={{ padding: 20 }}>Montando as páginas…</p>}
            {folhas && (
              <div className="fiel-dupla" style={{ gap: porVez === 2 ? 24 : 0 }}>
                {folhas.slice(inicio, inicio + porVez).map((f, k) => {
                  const g = f.g;
                  return (
                    <div key={inicio + k} className="fiel-moldura" style={{ width: g.w * g.escala, height: g.h * g.escala }}>
                      <div className="fiel-folha" style={{ width: g.w, height: g.h, padding: `${g.m.top}px ${g.m.right}px ${g.m.bottom}px ${g.m.left}px`, transform: g.escala !== 1 ? `scale(${g.escala})` : undefined }}>
                        {f.itens.map(({ b, opc }, i) => <div key={i} style={{ display: 'flow-root' }}><Bloco b={b} q={q} midia={midia} opc={opc} larguraMax={g.w - g.m.left - g.m.right} alturaMax={g.h - g.m.top - g.m.bottom} /></div>)}
                      </div>
                      <div className="fiel-num">{inicio + k + 1}</div>
                    </div>
                  );
                })}
              </div>
            )}
            {folhas && (
              <div className="bookbar">
                <span className="small" style={{ fontWeight: 600 }}>{porVez === 2 ? `Páginas ${inicio + 1}–${Math.min(inicio + 2, total)} / ${total}` : `Página ${inicio + 1} / ${total}`}</span>
                <div className="spacer" />
                {!celular && <><button className="btn" aria-pressed={!duas} onClick={() => setDuas(false)}>Uma página</button><button className="btn" aria-pressed={duas} onClick={() => setDuas(true)}>Duas páginas</button></>}
                <button className="btn" aria-label="Voltar" onClick={() => ir(inicio - porVez)}>‹</button>
                <button className="btn" aria-label="Avançar" onClick={() => ir(inicio + porVez)}>›</button>
              </div>
            )}
          </div>
        </>
      )}
      {pv && <div className="preview" style={{ left: pv.x, top: pv.y }} role="tooltip"><b>{pv.name}</b><span className="muted">{pv.summary}</span></div>}
    </div>
  );
}

// ---------- ajudantes para medir sem React ----------
function toCss(st) {
  const o = {};
  for (const [k, v] of Object.entries(st)) if (v !== undefined && v !== null) o[k] = typeof v === 'number' && !['lineHeight', 'fontWeight'].includes(k) ? v + 'px' : String(v);
  return o;
}
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function htmlRuns(runs) {
  return runs.map((r) => {
    if (r.img) return '';
    const st = [r.b && 'font-weight:700', r.i && 'font-style:italic', r.pt && `font-size:${r.pt * 1.3333}px`, r.fonte && `font-family:"${r.fonte}",Georgia,serif`, r.esp && `letter-spacing:${r.esp}px`, r.caps && 'text-transform:uppercase'].filter(Boolean).join(';');
    return `<span style='${st}'>${esc(r.t || '')}</span>`;
  }).join('');
}
