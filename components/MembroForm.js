'use client';
import FormAcao from './FormAcao';
import { alterarMembro } from '../app/acoes/equipe';

export default function MembroForm({ m, narrador, euMesmo }) {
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
          <label style={{ flex: '1 1 220px' }}>Protagonistas (separados por vírgula)<input className="input" name="protagonistas" defaultValue={(m.protagonistas || []).join(', ')} /></label>
          <label style={{ flex: '0 1 170px' }}>No RPG desde<input className="input" type="date" name="no_rpg_desde" defaultValue={m.no_rpg_desde || ''} /></label>
        </div>
      )}
    </FormAcao>
  );
}
