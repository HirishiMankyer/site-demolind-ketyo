'use client';
import { useState } from 'react';
import Link from 'next/link';
import FormAcao from './FormAcao';
import { alterarMembro } from '../app/acoes/equipe';

export default function MembroForm({ m, narrador, euMesmo, protagonistas = [] }) {
  const meus = protagonistas.filter((p) => p.jogador === m.id).map((p) => p.id);
  const [sel, setSel] = useState(() => new Set(meus));
  const livres = protagonistas.filter((p) => !p.jogador || p.jogador === m.id);
  const podeCargo = narrador && m.cargo !== 'narrador';
  const podeRpg = narrador;
  return (
    <FormAcao acao={alterarMembro} botao="Salvar" className="form">
      <input type="hidden" name="id" value={m.id} />
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <label style={{ flex: '1 1 180px' }}>Nome exibido<input className="input" name="nome" defaultValue={m.nome} minLength={2} maxLength={40} /></label>
        {!euMesmo && <label className="check" style={{ paddingBottom: 8 }}><input type="checkbox" name="nome_travado" defaultChecked={m.nome_travado} /> Nome travado</label>}
        {podeCargo && (
          <label style={{ flex: '0 1 150px' }}>Cargo
            <select name="cargo" defaultValue={m.cargo}>
              <option value="leitor">Leitor</option><option value="jogador">Jogador</option><option value="editor">Editor</option>
            </select>
          </label>
        )}
      </div>
      {podeRpg && (
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <fieldset style={{ flex: '1 1 260px', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px', margin: 0 }}>
            <legend className="small">Protagonistas que controla (máx. 3)</legend>
            <input type="hidden" name="prot_lista" value="1" />
            {!livres.length && <span className="small muted">Nenhum protagonista livre. Cadastre na aba <Link className="wl" href="/protagonistas">Protagonistas</Link>.</span>}
            <div className="row" style={{ gap: 12 }}>
              {livres.map((p) => (
                <label key={p.id} className="check small">
                  <input type="checkbox" name="prot" value={p.id} checked={sel.has(p.id)} disabled={!sel.has(p.id) && sel.size >= 3}
                    onChange={(e) => { const n = new Set(sel); e.target.checked ? n.add(p.id) : n.delete(p.id); setSel(n); }} />
                  {p.nome} <span className="muted">({p.rpg})</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label style={{ flex: '0 1 170px' }}>No RPG desde<input className="input" type="date" name="no_rpg_desde" defaultValue={m.no_rpg_desde || ''} /></label>
        </div>
      )}
    </FormAcao>
  );
}
