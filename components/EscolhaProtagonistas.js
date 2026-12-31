'use client';
// Caixas dos protagonistas (filtradas pelo RPG; no Gaiden, todos).
export default function EscolhaProtagonistas({ jogadores, rpg, marcados = [] }) {
  const sel = new Set(marcados.map((p) => `${p.perfil}|${p.nome}`));
  const itens = jogadores.flatMap((j) => j.protagonistas.filter((n) => rpg === 'Gaiden' || !j.rpgs?.[n] || j.rpgs[n] === rpg).map((n) => ({ v: `${j.perfil}|${n}`, n, j: j.nome, r: j.rpgs?.[n] })));
  return (
    <fieldset style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px' }}>
      <legend className="small">Protagonistas da sessão</legend>
      {rpg === 'Gaiden' && <p className="small muted" style={{ margin: '0 0 6px' }}>No Gaiden entram protagonistas de qualquer RPG — ou nenhum, se a história for só narrada por você.</p>}
      {!itens.length && <p className="small muted" style={{ margin: 0 }}>Nenhum protagonista deste RPG com jogador. Cadastre na aba Protagonistas.</p>}
      <div style={{ display: 'grid', gap: 6 }}>
        {itens.map((i) => <label key={i.v + rpg} className="check small"><input type="checkbox" name="prot" value={i.v} defaultChecked={sel.has(i.v)} /> {i.n} <span className="muted">({i.j}{rpg === 'Gaiden' && i.r ? ` · ${i.r}` : ''})</span></label>)}
      </div>
    </fieldset>
  );
}
