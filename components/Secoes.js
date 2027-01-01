'use client';
import { useEffect, useState } from 'react';
import { Block, Runs, group, anchor } from './Blocks';

// Nível de cada título: Seção 1, Nome 2, Tópico 3, Subnome 4, Item 5
export const nivelDe = (b) => (b.kind === 'h1' ? 1 : b.kind === 'h2' ? 2 : b.kind === 'h3' ? 3 : b.kind === 'h4' ? 4 : /^h[5-6]$/.test(b.kind) ? 5 : 0);

// Monta a árvore: cada título guarda tudo o que vem depois dele até um título do mesmo nível ou maior
function arvore(blocks) {
  const raiz = { nivel: 0, itens: [] }, pilha = [raiz];
  for (const b of group(blocks)) {
    const n = nivelDe(b);
    if (!n) { pilha[pilha.length - 1].itens.push(b); continue; }
    while (pilha[pilha.length - 1].nivel >= n) pilha.pop();
    const s = { nivel: n, b, itens: [] };
    pilha[pilha.length - 1].itens.push(s); pilha.push(s);
  }
  return raiz.itens;
}

function Itens({ itens, q }) {
  return itens.map((it, i) => {
    if (it.nivel) return (
      <details key={i} className={`dk-sec dk-sec-${it.nivel}`} open>
        <summary title="Clique para recolher ou abrir"><Block b={it.b} q={q} /></summary>
        <div className="dk-sec-corpo"><Itens itens={it.itens} q={q} /></div>
      </details>
    );
    if (it.kind === 'list') {
      const Tag = it.ordered ? 'ol' : 'ul';
      return <Tag key={i} className="dk-ul">{it.items.map((li, j) => <li key={j} style={{ marginLeft: (li.level || 0) * 22 }}><Runs runs={li.runs} q={q} /></li>)}</Tag>;
    }
    return <Block key={i} b={it} q={q} />;
  });
}

// Texto da wiki com tópicos que abrem e fecham (modo página e painel da sessão)
export function BlocosSecoes({ blocks, q }) {
  return <Itens itens={arvore(blocks)} q={q} />;
}

// Abre todos os tópicos fechados em volta de um elemento (para a busca e o sumário acharem o trecho)
export function abrirAte(el) {
  let d = el?.closest?.('details');
  while (d) { d.open = true; d = d.parentElement?.closest('details'); }
}
export function abrirTodos(caixa, abrir) {
  caixa?.querySelectorAll('details.dk-sec').forEach((d) => { d.open = abrir; });
}

// Sumário com numeração 1, 1.1, 1.1.1… (Seção, Nome, Tópico, Subnome). Os Itens (BÔNUS, OBSERVAÇÃO…) ficam de fora.
export function itensDoSumario(blocks, maxNivel = 4) {
  // a numeração segue o encaixe de verdade: um Subnome logo abaixo de um Nome vira 1.1.1, não 1.1.1.1
  const cont = [], pilha = [], out = [];
  blocks.forEach((b, i) => {
    const n = nivelDe(b); if (!n || n > maxNivel) return;
    while (pilha.length && pilha[pilha.length - 1] >= n) pilha.pop();
    pilha.push(n);
    const k = pilha.length;
    cont.length = k; cont[k - 1] = (cont[k - 1] || 0) + 1;
    out.push({ i, b, nivel: k, numero: cont.join('.'), texto: b.text, id: anchor(b.text) });
  });
  return out;
}

export function Sumario({ itens, onIr, ativo, aberto = true }) {
  if (!itens.length) return null;
  return (
    <details className="dk-sumario" open={aberto}>
      <summary>Sumário</summary>
      <ol>
        {itens.map((t, k) => (
          <li key={k} className={`nv-${t.nivel} ${ativo?.(t) ? 'on' : ''}`}>
            <button type="button" onClick={() => onIr(t)}><span className="num">{t.numero}</span>{t.texto}</button>
          </li>
        ))}
      </ol>
    </details>
  );
}

// Um botão só: recolhe tudo quando há tópicos abertos; abre tudo quando está tudo recolhido.
export function BotaoDobrar({ caixa, compacto = false }) {
  const [algumAberto, setAlgumAberto] = useState(true);
  useEffect(() => {
    const el = caixa.current; if (!el) return;
    const ver = () => setAlgumAberto(!!el.querySelector('details.dk-sec[open]') || !el.querySelector('details.dk-sec'));
    ver();
    el.addEventListener('toggle', ver, true);
    return () => el.removeEventListener('toggle', ver, true);
  });
  const rotulo = algumAberto ? 'Recolher tudo' : 'Abrir tudo';
  return (
    <button type="button" className="btn" title={algumAberto ? 'Recolher todos os tópicos' : 'Abrir todos os tópicos'} aria-label={algumAberto ? 'Recolher todos os tópicos' : 'Abrir todos os tópicos'}
      onClick={() => { abrirTodos(caixa.current, !algumAberto); setAlgumAberto(!algumAberto); }}>
      {compacto ? (algumAberto ? '⊟' : '⊞') : `${algumAberto ? '⊟' : '⊞'} ${rotulo}`}
    </button>
  );
}
