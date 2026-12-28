'use client';
import { useState } from 'react';
import FormAcao from '../FormAcao';
import { criarCapitulo } from '../../app/acoes/sessoes';

export default function NovoCapitulo({ proximos, jogadores }) {
  const [rpg, setRpg] = useState('RPG D.K.');
  const [numero, setNumero] = useState(proximos['RPG D.K.']);
  return (
    <FormAcao acao={criarCapitulo} botao="Abrir capítulo ao vivo">
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <label style={{ flex: '0 1 150px' }}>RPG
          <select name="rpg" value={rpg} onChange={(e) => { setRpg(e.target.value); setNumero(proximos[e.target.value]); }}>
            {Object.keys(proximos).map((r) => <option key={r}>{r}</option>)}
          </select>
        </label>
        <label style={{ flex: '0 1 120px' }}>Número<input className="input" type="number" min={1} name="numero" value={numero} onChange={(e) => setNumero(e.target.value)} required /></label>
        <label style={{ flex: '1 1 220px' }}>Título (opcional)<input className="input" name="titulo" maxLength={160} /></label>
        <label style={{ flex: '0 1 170px' }}>Ausência máxima (min)<input className="input" type="number" min={1} max={1440} name="ausencia" defaultValue={30} /></label>
      </div>
      <fieldset style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px' }}>
        <legend className="small">Protagonistas da sessão</legend>
        {!jogadores.length && <p className="small muted" style={{ margin: 0 }}>Nenhum jogador com protagonista ainda. Cadastre na aba Protagonistas e escolha o jogador.</p>}
        <div style={{ display: 'grid', gap: 6 }}>
          {jogadores.flatMap((j) => j.protagonistas.filter((n) => !j.rpgs?.[n] || j.rpgs[n] === rpg).map((n) => (
            <label key={j.perfil + n} className="check small"><input type="checkbox" name="prot" value={`${j.perfil}|${n}`} /> {n} <span className="muted">({j.nome})</span></label>
          )))}
        </div>
      </fieldset>
      <p className="small muted" style={{ margin: 0 }}>Número sugerido: o próximo livre do RPG. Só os protagonistas escolhidos enviam A.P.; os demais assistem e comentam no SC.</p>
    </FormAcao>
  );
}
