'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Emojis from '../Emojis';
import { FaixaAnexos, MAX_IMAGENS } from './ImagensMensagem';
import { envolver as envolverCampo, recuar, substituir, lerRecuoAuto, gravarRecuoAuto, lerTravessaoAuto, gravarTravessaoAuto } from '../../lib/campoTexto';

// Campo de mensagem no estilo Telegram: uma linha que cresce sozinha,
// botões de formatação escondidos em "Aa", e o botão redondo de enviar.
export default function Compositor({ valor, setValor, onEnviar, desabilitado, placeholder, enterEnvia = false, esquerda = null, vazio = null, maxLinhas = 8, onImagem = null, emojis = true, mencionaveis = null, onMencionar = null, recuoAuto = false, historico = false, travessaoAuto = false, anexos = null, setAnexos = null }) {
  const [auto, setAuto] = useState(false);
  useEffect(() => { if (recuoAuto) setAuto(lerRecuoAuto()); }, [recuoAuto]);
  const [travAuto, setTravAuto] = useState(false);
  useEffect(() => { if (travessaoAuto) setTravAuto(lerTravessaoAuto()); }, [travessaoAuto]);
  // Desfazer / Refazer digitação (guarda um passo a cada pausa curta)
  const hist = useRef({ pilha: [valor || ''], i: 0, aplicando: false, t: null });
  const [, setVerHist] = useState(0);
  useEffect(() => {
    if (!historico) return;
    const h = hist.current;
    if (h.aplicando) { h.aplicando = false; return; }
    if (!valor) { h.pilha = ['']; h.i = 0; setVerHist((x) => x + 1); return; } // enviou: começa de novo
    clearTimeout(h.t);
    h.t = setTimeout(() => {
      if (h.pilha[h.i] === valor) return;
      h.pilha = [...h.pilha.slice(0, h.i + 1), valor].slice(-200); h.i = h.pilha.length - 1; setVerHist((x) => x + 1);
    }, 450);
  }, [valor, historico]);
  const passo = (d) => {
    const h = hist.current;
    clearTimeout(h.t);
    if (h.pilha[h.i] !== valor) { h.pilha = [...h.pilha.slice(0, h.i + 1), valor]; h.i = h.pilha.length - 1; } // guarda o que estava sendo digitado
    const n = h.i + d; if (n < 0 || n >= h.pilha.length) return;
    h.i = n; h.aplicando = true; setValor(h.pilha[n]); setVerHist((x) => x + 1);
    requestAnimationFrame(() => { const el = ref.current; if (el) { el.focus(); const p = h.pilha[n].length; el.setSelectionRange(p, p); } });
  };
  const podeDesfazer = historico && (hist.current.i > 0 || hist.current.pilha[hist.current.i] !== valor);
  const podeRefazer = historico && hist.current.i < hist.current.pilha.length - 1 && hist.current.pilha[hist.current.i] === valor;
  const [sug, setSug] = useState(null); // lista do @: { ini, fim, itens, i }
  const arquivo = useRef(null);
  const arquivosAnexo = useRef(null);
  const anexar = (lista) => {
    if (!setAnexos) return;
    const imgs = [...(lista || [])].filter((f) => f.type?.startsWith('image/')).slice(0, Math.max(0, MAX_IMAGENS - anexos.length));
    if (imgs.length) setAnexos([...anexos, ...imgs.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
  };
  const [subindo, setSubindo] = useState(false);
  const mandarImagem = async (f) => { if (!f || !onImagem) return; setSubindo(true); try { await onImagem(f); } finally { setSubindo(false); if (arquivo.current) arquivo.current.value = ''; } };
  const ref = useRef(null);
  const cursor = useRef(null); // última posição do cursor (o emoji entra ali)
  const [formatar, setFormatar] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const rolagem = el.scrollTop; // não deixa o campo pular para o fim ao crescer
    el.style.height = 'auto';
    const linha = parseFloat(getComputedStyle(el).lineHeight) || 22;
    el.style.height = Math.min(el.scrollHeight, linha * maxLinhas + 16) + 'px';
    el.scrollTop = rolagem;
  }, [valor, maxLinhas]);
  const envolver = (antes, depois = antes) => envolverCampo(ref.current, antes, depois, setValor);
  const travessao = () => {
    const el = ref.current; if (!el) return;
    const v = el.value, a = el.selectionStart, ini = v.lastIndexOf('\n', a - 1) + 1;
    const antesDoCursor = v.slice(ini, a);
    const pos = antesDoCursor.trim() === '' ? a : a; // depois do recuo, se houver
    substituir(el, pos, pos, '— ', pos + 2, pos + 2, setValor);
  };
  const norm = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const procurarMencao = (texto, pos) => {
    if (!mencionaveis) return;
    const m = /(^|\s)@([^\s@]{0,24})$/.exec(texto.slice(0, pos));
    if (!m) { setSug(null); return; }
    const q = norm(m[2]);
    const itens = mencionaveis.filter((x) => norm(x.nome).replace(/\s+/g, '').includes(q) || norm(x.nome).startsWith(q)).slice(0, 7);
    setSug(itens.length ? { ini: pos - m[2].length - 1, fim: pos, itens, i: 0 } : null);
  };
  const escolher = (x) => {
    const el = ref.current; const ins = '@' + x.nome + ' ';
    const novo = valor.slice(0, sug.ini) + ins + valor.slice(sug.fim);
    setValor(novo); onMencionar?.(x.id); setSug(null);
    const pos = sug.ini + ins.length; cursor.current = [pos, pos];
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(pos, pos); });
  };
  const tecla = (e) => {
    if (sug) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setSug({ ...sug, i: (sug.i + (e.key === 'ArrowDown' ? 1 : sug.itens.length - 1)) % sug.itens.length }); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); escolher(sug.itens[sug.i]); return; }
      if (e.key === 'Escape') { setSug(null); return; }
    }
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Tab' && !mod && !e.altKey) { e.preventDefault(); recuar(ref.current, e.shiftKey, setValor); return; }
    if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); envolver('**'); }
    else if (mod && e.key.toLowerCase() === 'i') { e.preventDefault(); envolver('*'); }
    else if (e.key === 'Enter' && (mod || (enterEnvia && !e.shiftKey && !('ontouchstart' in window)))) { e.preventDefault(); if (valor.trim()) onEnviar(); }
  };
  const temTexto = !!valor.trim();
  const porEmoji = (e) => {
    const el = ref.current; const [a, b] = cursor.current ?? [valor.length, valor.length];
    setValor(valor.slice(0, a) + e + valor.slice(b));
    cursor.current = [a + e.length, a + e.length];
    requestAnimationFrame(() => { if (el) { el.focus(); el.setSelectionRange(a + e.length, a + e.length); } });
  };
  const colar = (e) => {
    const fs = [...(e.clipboardData?.files || [])].filter((x) => x.type.startsWith('image/'));
    if (fs.length && setAnexos) { e.preventDefault(); anexar(fs); return; }
    if (fs[0] && onImagem) { e.preventDefault(); mandarImagem(fs[0]); }
  };
  return (
    <div className="compositor">
      {formatar && (
        <div className="comp-formatos" role="toolbar" aria-label="Formatação">
          <button type="button" className="btn" title="Negrito (Ctrl+B)" onClick={() => envolver('**')} disabled={desabilitado}><b>B</b></button>
          <button type="button" className="btn" title="Itálico (Ctrl+I)" onClick={() => envolver('*')} disabled={desabilitado}><i>I</i></button>
          <button type="button" className="btn" title="Travessão de diálogo" onClick={travessao} disabled={desabilitado}>—</button>
          <button type="button" className="btn" title="Aspas para pensamento" onClick={() => envolver('"')} disabled={desabilitado}>" "</button>
          <button type="button" className="btn" title="Recuo de parágrafo (Tab · Shift+Tab tira)" onClick={() => recuar(ref.current, false, setValor)} disabled={desabilitado}>⇥</button>
          {historico && <span className="so-cel-hist row" style={{ gap: 4 }}>
            <button type="button" className="btn" disabled={desabilitado || !podeDesfazer} onClick={() => passo(-1)} title="Desfazer digitação">↶ Desfazer</button>
            <button type="button" className="btn" disabled={desabilitado || !podeRefazer} onClick={() => passo(1)} title="Repetir digitação">↷ Repetir</button>
          </span>}
          {travessaoAuto && <button type="button" className="btn" aria-pressed={travAuto} title="Ao enviar, os - e – de fala viram travessão (—)" onClick={() => { setTravAuto(!travAuto); gravarTravessaoAuto(!travAuto); }}>— automático{travAuto ? ': sim' : ''}</button>}
          {recuoAuto && <button type="button" className="btn" aria-pressed={auto} title="Ao enviar, cada parágrafo ganha o recuo sozinho" onClick={() => { setAuto(!auto); gravarRecuoAuto(!auto); }}>⇥ automático{auto ? ': sim' : ''}</button>}
        </div>
      )}
      {sug && (
        <div className="mencoes-pop" role="listbox" aria-label="Citar membro">
          {sug.itens.map((x, i) => <button key={x.id} type="button" role="option" aria-selected={i === sug.i} onMouseDown={(e) => { e.preventDefault(); escolher(x); }}>@{x.nome}{x.sub && <span className="small muted"> · {x.sub}</span>}</button>)}
        </div>
      )}
      {setAnexos && anexos.length > 0 && <FaixaAnexos arquivos={anexos} setArquivos={setAnexos} desabilitado={desabilitado} />}
      <div className="comp-linha">
        <button type="button" className="comp-ico" aria-pressed={formatar} onClick={() => setFormatar(!formatar)} title="Formatação" aria-label="Mostrar formatação">Aa</button>
        {esquerda}
        {emojis && <Emojis onEscolher={porEmoji} desabilitado={desabilitado} />}
        {onImagem && <>
          <button type="button" className="comp-ico" disabled={desabilitado || subindo} onClick={() => arquivo.current?.click()} title="Enviar imagem" aria-label="Enviar imagem">{subindo ? '⏳' : '🖼'}</button>
          <input ref={arquivo} type="file" accept="image/*" hidden onChange={(e) => mandarImagem(e.target.files?.[0])} />
        </>}
        {setAnexos && <>
          <button type="button" className="comp-ico" disabled={desabilitado || anexos.length >= MAX_IMAGENS} onClick={() => arquivosAnexo.current?.click()} title={`Anexar imagens (até ${MAX_IMAGENS})`} aria-label="Anexar imagens">📎{anexos.length > 0 && <small>{anexos.length}</small>}</button>
          <input ref={arquivosAnexo} type="file" accept="image/*" multiple hidden onChange={(e) => { anexar(e.target.files); e.target.value = ''; }} />
        </>}
        {historico && <>
          <button type="button" className="comp-ico comp-hist" disabled={desabilitado || !podeDesfazer} onClick={() => passo(-1)} title="Desfazer digitação" aria-label="Desfazer digitação">↶</button>
          <button type="button" disabled={desabilitado || !podeRefazer} onClick={() => passo(1)} title="Repetir digitação" aria-label="Repetir digitação" className="comp-ico comp-hist">↷</button>
        </>}
        <textarea ref={ref} rows={1} value={valor} onChange={(e) => { setValor(e.target.value); procurarMencao(e.target.value, e.target.selectionStart); }} onKeyDown={tecla} onPaste={colar} onSelect={(e) => { cursor.current = [e.target.selectionStart, e.target.selectionEnd]; }} onBlur={() => setTimeout(() => setSug(null), 150)} disabled={desabilitado} placeholder={placeholder} maxLength={8000} aria-label={placeholder} />
        {temTexto || !vazio
          ? <button type="button" className="comp-enviar" onClick={onEnviar} disabled={desabilitado || !temTexto} aria-label="Enviar" title="Enviar">
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z" /></svg>
            </button>
          : vazio}
      </div>
    </div>
  );
}
