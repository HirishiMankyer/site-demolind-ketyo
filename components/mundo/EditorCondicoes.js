'use client';
import { CONDICOES, MODOS_QUEM, TURNOS, ALVOS_VEZES, EFEITOS } from '../../lib/mundoCond';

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
    protagonistas: (opcoes.protagonistas || []).map((p) => ({ id: p.id, r: p.nome })),
    bisbilhotou: (opcoes.conversas || []).map((c) => ({ id: c.id, r: `${c.titulo || 'Conversa #' + c.id}${localNome[c.local] ? ` (${localNome[c.local]})` : ''}` })),
    npc: (opcoes.npcs || []).map((n) => ({ id: n.id, r: n.nome }))
  };
}

// Resumo de uma lista de condições, em palavras
export function resumo(conds, alvos) {
  const nome = (lista, id) => lista?.find((x) => x.id === Number(id))?.r || `#${id}`;
  const lista = (t) => alvos[t === 'foi_notado' || t === 'conversa' || t === 'notado' ? 'bisbilhotou' : t === 'resposta' ? 'respondeu' : t === 'fala' ? 'ouviu' : t === 'objeto' ? 'examinou' : t === 'npc' ? 'falou_com' : t];
  return (conds || []).map((c) => {
    let t;
    if (c.tipo === 'quem') t = c.modo === 'qualquer' ? 'qualquer protagonista' : c.modo === 'visitante' ? 'só visitantes' : `${c.modo === 'exceto' ? 'menos ' : ''}${nome(alvos.protagonistas, c.id)}`;
    else if (c.tipo === 'turno') t = `de ${TURNOS[c.valor] || c.valor}`;
    else if (c.tipo === 'humor') t = `humor de ${nome(alvos.npc, c.id)} ${c.op === 'menor' ? '≤' : '≥'} ${c.valor}`;
    else if (c.tipo === 'vezes') t = `${ALVOS_VEZES[c.alvo]} ${nome(lista(c.alvo), c.id)} ${c.valor}+ vezes`;
    else if (c.tipo === 'leu_wiki') t = `leu a wiki ${c.slug}${c.inteira ? ' (inteira)' : ''}`;
    else t = `${CONDICOES[c.tipo].toLowerCase()}: ${nome(lista(c.tipo), c.id)}${c.inteira ? ' (inteiro)' : ''}`;
    return (c.nao ? 'NÃO ' : '') + t;
  }).join(' · ');
}

// Editor de uma lista de condições (todas precisam valer)
export default function EditorCondicoes({ value, onChange, alvos, npcAtual = null }) {
  const lista = Array.isArray(value) ? value : [];
  const mudar = (i, d) => onChange(lista.map((c, j) => (j === i ? { ...c, ...d } : c)));
  const tirar = (i) => onChange(lista.filter((_, j) => j !== i));
  const novo = (tipo) => onChange([...lista, tipo === 'quem' ? { tipo, modo: 'protagonista' } : tipo === 'turno' ? { tipo, valor: 'noite' } : tipo === 'humor' ? { tipo, id: npcAtual || null, op: 'menor', valor: -30 } : tipo === 'vezes' ? { tipo, alvo: 'resposta', valor: 3 } : { tipo }]);
  const listaDe = (t) => alvos[t === 'foi_notado' || t === 'conversa' || t === 'notado' ? 'bisbilhotou' : t === 'resposta' ? 'respondeu' : t === 'fala' ? 'ouviu' : t === 'objeto' ? 'examinou' : t === 'npc' ? 'falou_com' : t];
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
          {c.tipo === 'humor' && (
            <>
              <Alvo lista={alvos.npc} value={c.id} onChange={(id) => mudar(i, { id })} />
              <select className="input" value={c.op} onChange={(e) => mudar(i, { op: e.target.value })} aria-label="Comparação">
                <option value="menor">menor ou igual a</option>
                <option value="maior">maior ou igual a</option>
              </select>
              <input className="input" type="number" min={-100} max={100} value={c.valor ?? 0} onChange={(e) => mudar(i, { valor: e.target.value })} style={{ width: 80 }} aria-label="Humor" />
            </>
          )}
          {c.tipo === 'vezes' && (
            <>
              <select className="input" value={c.alvo} onChange={(e) => mudar(i, { alvo: e.target.value, id: null })} aria-label="O quê">
                {Object.entries(ALVOS_VEZES).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
              </select>
              <Alvo lista={listaDe(c.alvo)} value={c.id} onChange={(id) => mudar(i, { id })} />
              <span className="small">pelo menos</span>
              <input className="input" type="number" min={1} max={999} value={c.valor ?? 1} onChange={(e) => mudar(i, { valor: e.target.value })} style={{ width: 70 }} aria-label="Vezes" />
              <span className="small">vezes</span>
            </>
          )}
          {!['quem', 'turno', 'leu_wiki', 'humor', 'vezes'].includes(c.tipo) && <Alvo lista={listaDe(c.tipo)} value={c.id} onChange={(id) => mudar(i, { id })} />}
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

// Resumo dos efeitos, em palavras
export function resumoEfeitos(efs, alvos) {
  const nome = (id) => (id ? alvos.npc?.find((x) => x.id === Number(id))?.r || `#${id}` : 'este NPC');
  return (efs || []).map((e) => {
    const t = e.tipo === 'humor' ? `humor de ${nome(e.npc)} ${e.modo === 'definir' ? '= ' : Number(e.valor) >= 0 ? '+' : ''}${e.valor}`
      : e.tipo === 'bloquear' ? `${nome(e.npc)} não fala por ${e.valor} min`
      : e.tipo === 'desbloquear' ? `${nome(e.npc)} volta a falar` : 'expulsa do lugar';
    return t + (e.uma_vez ? ' (só na 1ª vez)' : '');
  }).join(' · ');
}

// Editor de efeitos: o que acontece quando a fala é ouvida, a resposta escolhida ou a pessoa é notada
export function EditorEfeitos({ value, onChange, alvos, rotuloNpc = 'deste NPC' }) {
  const lista = Array.isArray(value) ? value : [];
  const mudar = (i, d) => onChange(lista.map((c, j) => (j === i ? { ...c, ...d } : c)));
  const tirar = (i) => onChange(lista.filter((_, j) => j !== i));
  const novo = (tipo) => onChange([...lista, tipo === 'humor' ? { tipo, modo: 'somar', valor: -10 } : tipo === 'bloquear' ? { tipo, valor: 30 } : { tipo }]);
  return (
    <div className="mundo-conds">
      {lista.length === 0 && <p className="small muted" style={{ margin: 0 }}>Sem efeitos.</p>}
      {lista.map((e, i) => (
        <div key={i} className="mundo-cond efeito">
          <span className="small"><b>{EFEITOS[e.tipo]}</b></span>
          {e.tipo !== 'expulsar' && (
            <select className="input" value={e.npc || ''} onChange={(ev) => mudar(i, { npc: Number(ev.target.value) || null })} aria-label="De quem">
              <option value="">{rotuloNpc}</option>
              {(alvos.npc || []).map((n) => <option key={n.id} value={n.id}>de {n.r}</option>)}
            </select>
          )}
          {e.tipo === 'humor' && (
            <>
              <select className="input" value={e.modo} onChange={(ev) => mudar(i, { modo: ev.target.value })} aria-label="Como">
                <option value="somar">somar</option>
                <option value="definir">deixar em</option>
              </select>
              <input className="input" type="number" min={-100} max={100} value={e.valor ?? 0} onChange={(ev) => mudar(i, { valor: ev.target.value })} style={{ width: 80 }} aria-label="Valor" />
            </>
          )}
          {e.tipo === 'bloquear' && (
            <>
              <span className="small">por</span>
              <input className="input" type="number" min={1} max={10080} value={e.valor ?? 30} onChange={(ev) => mudar(i, { valor: ev.target.value })} style={{ width: 90 }} aria-label="Minutos" />
              <span className="small">minutos</span>
            </>
          )}
          <label className="check small"><input type="checkbox" checked={!!e.uma_vez} onChange={(ev) => mudar(i, { uma_vez: ev.target.checked })} /> só na 1ª vez</label>
          <button type="button" className="btn" onClick={() => tirar(i)} aria-label="Tirar efeito">✕</button>
        </div>
      ))}
      {lista.length < 12 && (
        <select className="input mundo-cond-nova" value="" onChange={(ev) => ev.target.value && novo(ev.target.value)} aria-label="Adicionar efeito">
          <option value="">＋ Adicionar efeito…</option>
          {Object.entries(EFEITOS).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
        </select>
      )}
    </div>
  );
}
