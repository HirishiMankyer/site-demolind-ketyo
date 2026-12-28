'use client';
import { useState } from 'react';
import FormAcao from '../FormAcao';
import { criarCapitulo } from '../../app/acoes/sessoes';
import EscolhaRpg from '../EscolhaRpg';

export default function NovoCapitulo({ proximos, jogadores, agenda }) {
  const [rpg, setRpg] = useState(agenda?.rpg || 'RPG W.E.');
  const [gaiden, setGaiden] = useState(agenda?.gaiden_de || '');
  const numAgenda = agenda?.numero || Number(/^\s*(?:Cap[ií]tulo\s*)?(\d+)/i.exec(agenda?.titulo || '')?.[1]) || null;
  const [numero, setNumero] = useState(numAgenda || (agenda?.rpg === 'Gaiden' ? proximos.gaiden[agenda.gaiden_de] || 1 : proximos.rpgs[agenda?.rpg || 'RPG W.E.']));
  return (
    <FormAcao acao={criarCapitulo} botao="Abrir capítulo ao vivo">
      {agenda && <input type="hidden" name="agenda" value={agenda.id} />}
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <EscolhaRpg {...{ proximos, rpg, setRpg, gaiden, setGaiden, numero, setNumero }} />
        <label style={{ flex: '1 1 220px' }}>Título (opcional)<input className="input" name="titulo" maxLength={160} defaultValue={agenda?.titulo_capitulo || ''} /></label>
        <label style={{ flex: '0 1 170px' }}>Ausência máxima (min)<input className="input" type="number" min={1} max={1440} name="ausencia" defaultValue={30} /></label>
      </div>
      <fieldset style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px' }}>
        <legend className="small">Protagonistas da sessão</legend>
        {!jogadores.length && <p className="small muted" style={{ margin: 0 }}>Nenhum jogador com protagonista ainda. Cadastre na aba Protagonistas e escolha o jogador.</p>}
        <div style={{ display: 'grid', gap: 6 }}>
          {jogadores.flatMap((j) => j.protagonistas.filter((n) => rpg === 'Gaiden' || !j.rpgs?.[n] || j.rpgs[n] === rpg).map((n) => (
            <label key={j.perfil + n} className="check small"><input type="checkbox" name="prot" value={`${j.perfil}|${n}`} /> {n} <span className="muted">({j.nome})</span></label>
          )))}
        </div>
      </fieldset>
      <p className="small muted" style={{ margin: 0 }}>Número sugerido: o próximo livre do RPG (no Gaiden, o próximo do personagem). No Gaiden aparecem os protagonistas de todos os RPGs. Só os protagonistas escolhidos enviam A.P.; os demais assistem e comentam no SC.</p>
    </FormAcao>
  );
}
