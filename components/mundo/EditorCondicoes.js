'use client';
import { CONDICOES, MODOS_QUEM, TURNOS } from '../../lib/mundoCond';

const corta = (t, n = 40) => { const s = String(t || ''); return s.length > n ? s.slice(0, n) + '…' : s; };

// Listas para escolher o alvo de cada condição
export function alvosDe(opcoes) {
  const npcNome = Object.fromEntries((opcoes.npcs || []).map((n) => [n.id, n.nome]));
  const localNome = Object.fromEntries((opcoes.locais || []).map((l) => [l.id, l.nome]));
  const falaNpc = Object.fromEntries((opcoes.falas || []).map((f) => [f.id, f.npc]));
  return {
    examinou: (opcoes.objetos || []).map((o) => ({ id: o.id, r: `${o.nome}${localNome[o.local] ? ` (${localNome[o.local]})` : ''}` })),
    ouviu: (opcoes.falas || []).map((f) => ({ id: f.id, r: `${npcNome[f.npc] || 'NPC'} · ${f.titulo || corta(f.texto)}` })),
    respondeu: (opcoes.respostas || []).map((r) => ({ id: r.id, r: `${npcNome[falaNpc[r.fala]] || 'NPC'} · “${corta(r.texto)}”` })),
    falou_com: (opcoes.npcs || []).map((n) => ({ id: n.id, r: n.nome })),
    visitou: (opcoes.locais || []).map((l) => ({ id: l.id, r: l.nome })),
    leu_capitulo: (opcoes.capitulos || []).map((c) => ({ id: c.id, r: `${c.rpg} · ${c.numero}${c.titulo ? ` · ${corta(c.titulo, 30)}` : ''}` })),
    protagonistas: (opcoes.protagonistas || []).map((p) => ({ id: p.id, r: p.nome }))
  };
}

// Resumo de uma lista de condições, em palavras
export function resumo(conds, alvos) {
  const nome = (lista, id) => lista?.find((x) => x.id === Number(id))?.r || `#${id}`;
  return (conds || []).map((c) => {
    let t;
    if (c.tipo === 'quem') t = c.modo === 'qualquer' ? 'qualquer protagonista' : c.modo === 'visitante' ? 'só visitantes' : `${c.modo === 'exceto' ? 'menos ' : ''}${nome(alvos.protagonistas, c.id)}`;
    else if (c.tipo === 'turno') t = `de ${TURNOS[c.valor] || c.valor}`;
    else if (c.tipo === 'leu_wiki') t = `leu a wiki ${c.slug}${c.inteira ? ' (inteira)' : ''}`;
    else t = `${CONDICOES[c.tipo].toLowerCase()}: ${nome(alvos[c.tipo], c.id)}${c.inteira ? ' (inteiro)' : ''}`;
    return (c.nao ? 'NÃO ' : '') + t;
  }).join(' · ');
}

// Editor de uma lista de condições (todas precisam valer)
export default function EditorCondicoes({ value, onChange, alvos }) {
  const lista = Array.isArray(value) ? value : [];
  const mudar = (i, d) => onChange(lista.map((c, j) => (j === i ? { ...c, ...d } : c)));
  const tirar = (i) => onChange(lista.filter((_, j) => j !== i));
  const novo = (tipo) => onChange([...lista, tipo === 'quem' ? { tipo, modo: 'protagonista' } : tipo === 'turno' ? { tipo, valor: 'noite' } : { tipo }]);
  return (
    <div className="mundo-conds">
      {lista.length === 0 && <p className="small muted" style={{ margin: 0 }}>Sem condições: aparece para todos.</p>}
      {lista.map((c, i) => (
        <div key={i} className="mundo-cond">
          <select className="input" value={c.nao ? 'nao' : 'sim'} onChange={(e) => mudar(i, { nao: e.target.value === 'nao' })} aria-label="Precisa ou não">
            <option value="sim">Precisa</option>
            <option value="nao">Precisa NÃO</option>
          </select>
          <span className="small"><b>{CONDICOES[c.tipo]}</b></span>
          {c.tipo === 'quem' && (
            <>
              <select className="input" value={c.modo} onChange={(e) => mudar(i, { modo: e.target.value })} aria-label="Quem">
                {Object.entries(MODOS_QUEM).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
              </select>
              {(c.modo === 'protagonista' || c.modo === 'exceto') && <Alvo lista={alvos.protagonistas} value={c.id} onChange={(id) => mudar(i, { id })} />}
            </>
          )}
          {c.tipo === 'turno' && (
            <select className="input" value={c.valor} onChange={(e) => mudar(i, { valor: e.target.value })} aria-label="Turno">
              {Object.entries(TURNOS).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
            </select>
          )}
          {c.tipo === 'leu_wiki' && <input className="input" value={c.slug || ''} onChange={(e) => mudar(i, { slug: e.target.value })} placeholder="endereço da wiki (ex.: rentaro)" aria-label="Wiki" />}
          {!['quem', 'turno', 'leu_wiki'].includes(c.tipo) && <Alvo lista={alvos[c.tipo]} value={c.id} onChange={(id) => mudar(i, { id })} />}
          {(c.tipo === 'leu_wiki' || c.tipo === 'leu_capitulo') && (
            <label className="check small"><input type="checkbox" checked={!!c.inteira} onChange={(e) => mudar(i, { inteira: e.target.checked })} /> até o fim</label>
          )}
          <button type="button" className="btn" onClick={() => tirar(i)} aria-label="Tirar condição">✕</button>
        </div>
      ))}
      {lista.length < 12 && (
        <select className="input mundo-cond-nova" value="" onChange={(e) => e.target.value && novo(e.target.value)} aria-label="Adicionar condição">
          <option value="">＋ Adicionar condição…</option>
          {Object.entries(CONDICOES).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
        </select>
      )}
    </div>
  );
}

function Alvo({ lista = [], value, onChange }) {
  return (
    <select className="input" value={value || ''} onChange={(e) => onChange(Number(e.target.value) || null)} aria-label="Qual">
      <option value="">Escolha…</option>
      {lista.map((x) => <option key={x.id} value={x.id}>{x.r}</option>)}
    </select>
  );
}
