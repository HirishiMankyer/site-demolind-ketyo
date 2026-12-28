'use client';
import { useState } from 'react';

// Caixas dos protagonistas presentes no capítulo (só os da aba Protagonistas).
export default function EscolhaPresentes({ todos, rpg, marcados = [], valor, setValor }) {
  const [verTodos, setVerTodos] = useState(false);
  const [interno, setInterno] = useState(marcados);
  const sel = valor ?? interno;
  const mudar = (nome, on) => { const n = on ? [...new Set([...sel, nome])] : sel.filter((x) => x !== nome); (setValor || setInterno)(n); };
  const doRpg = (p) => rpg === 'Gaiden' || !p.rpg || p.rpg === rpg;
  const lista = todos.filter((p) => verTodos || doRpg(p) || sel.includes(p.nome));
  return (
    <fieldset className="campo-grupo">
      <legend>Protagonistas presentes</legend>
      {!todos.length && <p className="small muted" style={{ margin: 0 }}>Nenhum protagonista cadastrado na aba Protagonistas.</p>}
      <div className="row" style={{ gap: '6px 16px' }}>
        {lista.map((p) => (
          <label key={p.nome} className="check small">
            <input type="checkbox" name="presentes" value={p.nome} checked={sel.includes(p.nome)} onChange={(e) => mudar(p.nome, e.target.checked)} />
            {p.nome}{p.rpg && p.rpg !== rpg ? <span className="muted"> · {p.rpg}</span> : ''}{!p.ativo && <span className="muted"> (ex)</span>}
          </label>
        ))}
      </div>
      {todos.some((p) => !doRpg(p)) && <button type="button" className="link-btn" style={{ justifySelf: 'start' }} onClick={() => setVerTodos(!verTodos)}>{verTodos ? 'Mostrar só os deste RPG' : 'Mostrar os de outros RPGs'}</button>}
    </fieldset>
  );
}
