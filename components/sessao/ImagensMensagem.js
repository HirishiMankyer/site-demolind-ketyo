'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { urlImagem, urlBaixar } from '../../lib/imagens';
import { useFora } from '../../lib/useFora';
import { copiarMensagem } from '../../lib/copiar';

export const MAX_IMAGENS = 5;

function useUrl(caminho) {
  const [url, setUrl] = useState(null);
  useEffect(() => { let vivo = true; setUrl(null); if (caminho) urlImagem(caminho).then((u) => vivo && setUrl(u)); return () => { vivo = false; }; }, [caminho]);
  return url;
}

function Miniatura({ caminho, ativa, onClick, onMouseEnter }) {
  const url = useUrl(caminho);
  return <button type="button" className={`imgs-mini ${ativa ? 'on' : ''}`} onClick={onClick} onMouseEnter={onMouseEnter} aria-label="Ver esta imagem">{url ? <img src={url} alt="" /> : null}</button>;
}

// Ícone ao lado do nome: passar o mouse mostra as imagens; clicar deixa aberto, com "Baixar".
export function IconeImagens({ caminhos }) {
  const [modo, setModo] = useState(null); // null | 'olhar' (mouse por cima) | 'fixo' (clicou)
  const [i, setI] = useState(0);
  const [baixando, setBaixando] = useState(false);
  const caixa = useRef(null), pop = useRef(null);
  const tFechar = useRef(null);
  useFora(modo === 'fixo', () => setModo(null), caixa, pop);
  const entrar = () => { clearTimeout(tFechar.current); if (!modo && temMouse()) setModo('olhar'); };
  const sair = () => { if (modo === 'olhar') { clearTimeout(tFechar.current); tFechar.current = setTimeout(() => setModo((m) => (m === 'olhar' ? null : m)), 150); } };
  const temMouse = () => typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches;
  const atual = caminhos[Math.min(i, caminhos.length - 1)];
  const url = useUrl(modo ? atual : null);
  // a caixa fica por cima de tudo (a lista da cena corta o que passa da borda)
  const [pos, setPos] = useState(null);
  useEffect(() => {
    if (!modo) return;
    const calc = () => {
      const r = caixa.current?.getBoundingClientRect(); if (!r) return;
      const W = document.documentElement.clientWidth || window.innerWidth, Hh = document.documentElement.clientHeight || window.innerHeight, w = Math.min(440, W - 16);
      const left = Math.max(8, Math.min(r.left, W - w - 8));
      const embaixo = Hh - r.bottom, emcima = r.top;
      setPos(embaixo >= 380 || embaixo >= emcima ? { left, width: w, top: r.bottom, maxHeight: embaixo - 8 } : { left, width: w, bottom: Hh - r.top, maxHeight: emcima - 8, cima: true });
    };
    calc();
    window.addEventListener('scroll', calc, true); window.addEventListener('resize', calc);
    return () => { window.removeEventListener('scroll', calc, true); window.removeEventListener('resize', calc); };
  }, [modo]);
  const baixar = async () => {
    setBaixando(true);
    try { const u = await urlBaixar(atual); if (u) { const a = document.createElement('a'); a.href = u; a.download = ''; document.body.appendChild(a); a.click(); a.remove(); } } finally { setBaixando(false); }
  };
  if (!caminhos?.length) return null;
  const n = caminhos.length;
  return (
    <span className="imgs-msg" ref={caixa}
      onMouseEnter={entrar} onMouseLeave={sair}>
      <button type="button" className="imgs-ico" aria-pressed={modo === 'fixo'} onClick={() => setModo(modo === 'fixo' ? null : 'fixo')}
        title={`${n} ${n === 1 ? 'imagem anexada' : 'imagens anexadas'}`} aria-label={`Ver ${n} ${n === 1 ? 'imagem anexada' : 'imagens anexadas'}`}>
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm0 2v9.6l3.3-3.3a1 1 0 0 1 1.4 0l2.8 2.8 4.3-4.3a1 1 0 0 1 1.4 0l.8.8V6zm4 4.5A1.5 1.5 0 1 0 9 7.5a1.5 1.5 0 0 0 0 3z" /></svg>
        {n > 1 && <span>{n}</span>}
      </button>
      {modo && typeof document !== 'undefined' && createPortal(
        <div ref={pop} onMouseEnter={() => clearTimeout(tFechar.current)} onMouseLeave={sair} className={`imgs-pop ${modo === 'fixo' ? 'fixo' : ''} ${pos?.cima ? 'cima' : ''}`} role="dialog" aria-label="Imagens anexadas" style={pos ? { left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, '--alt': pos.maxHeight + 'px' } : { visibility: 'hidden' }}>
          <div className="imgs-grande">{url ? <img src={url} alt={`Imagem ${i + 1} de ${n}`} /> : <div className="img-chat carregando" />}</div>
          {n > 1 && <div className="imgs-lista">{caminhos.map((c, k) => <Miniatura key={c} caminho={c} ativa={k === i} onClick={() => setI(k)} onMouseEnter={() => setI(k)} />)}</div>}
          <div className="row imgs-botoes">
            <span className="small muted">{n > 1 ? `${i + 1} de ${n}` : 'Imagem anexada'}</span>
            <span style={{ flex: 1 }} />
            {n > 1 && <><button type="button" className="btn" onClick={() => setI((i + n - 1) % n)} aria-label="Anterior">‹</button><button type="button" className="btn" onClick={() => setI((i + 1) % n)} aria-label="Próxima">›</button></>}
            <button type="button" className="btn" onClick={baixar} disabled={baixando}>{baixando ? 'Baixando…' : '⬇ Baixar'}</button>
            {url && <a className="btn" href={url} target="_blank" rel="noopener">Abrir</a>}
            {modo === 'fixo' && <button type="button" className="btn" onClick={() => setModo(null)} aria-label="Fechar">✕</button>}
          </div>
        </div>, document.body
      )}
    </span>
  );
}

// Miniatura de um arquivo ainda não enviado (ou já enviado), com ✕ para tirar
function Chip({ src, caminho, onTirar }) {
  const urlEnviada = useUrl(caminho);
  const u = src || urlEnviada;
  return (
    <span className="anexo-chip">
      {u ? <img src={u} alt="" /> : <span className="img-chat carregando" />}
      <button type="button" onClick={onTirar} aria-label="Tirar imagem" title="Tirar imagem">✕</button>
    </span>
  );
}

// Faixa com as imagens escolhidas. arquivos: [{ file, url }] (novos); caminhos: já enviados (na edição)
export function FaixaAnexos({ arquivos = [], setArquivos, caminhos = [], setCaminhos, desabilitado }) {
  const input = useRef(null);
  const total = arquivos.length + caminhos.length;
  const adicionar = (lista) => {
    const imgs = [...(lista || [])].filter((f) => f.type?.startsWith('image/')).slice(0, Math.max(0, MAX_IMAGENS - total));
    if (imgs.length) setArquivos([...arquivos, ...imgs.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
  };
  const tirarNovo = (k) => { URL.revokeObjectURL(arquivos[k].url); setArquivos(arquivos.filter((_, j) => j !== k)); };
  return (
    <div className="anexos-faixa">
      {caminhos.map((c) => <Chip key={c} caminho={c} onTirar={() => setCaminhos(caminhos.filter((x) => x !== c))} />)}
      {arquivos.map((a, k) => <Chip key={a.url} src={a.url} onTirar={() => tirarNovo(k)} />)}
      {total < MAX_IMAGENS && <button type="button" className="btn anexo-mais" disabled={desabilitado} onClick={() => input.current?.click()}>+ Imagem</button>}
      <span className="small muted">{total}/{MAX_IMAGENS}</span>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { adicionar(e.target.files); e.target.value = ''; }} />
    </div>
  );
}

// "Copiar" no rodapé da mensagem: leva junto o negrito, o itálico e os recuos
export function BotaoCopiar({ texto }) {
  const [ok, setOk] = useState(null);
  useEffect(() => { if (ok === null) return; const t = setTimeout(() => setOk(null), 1600); return () => clearTimeout(t); }, [ok]);
  return <button className="link-btn" title="Copiar o texto com a formatação" onClick={async () => setOk(await copiarMensagem(texto))}>{ok === true ? 'Copiado ✓' : ok === false ? 'Não deu para copiar' : 'Copiar'}</button>;
}
