'use client';
import { RPGS } from '../lib/rpgs';

// RPG, "Gaiden de qual personagem" e número sugerido (o próximo livre).
export default function EscolhaRpg({ proximos, rpg, setRpg, gaiden, setGaiden, numero, setNumero }) {
  const sugerir = (r, g) => setNumero(r === 'Gaiden' ? (proximos.gaiden[g?.trim()] || 1) : (proximos.rpgs[r] || 1));
  return (
    <>
      <label style={{ flex: '0 1 150px' }}>RPG
        <select name="rpg" value={rpg} onChange={(e) => { setRpg(e.target.value); sugerir(e.target.value, gaiden); }}>{RPGS.map((r) => <option key={r}>{r}</option>)}</select>
      </label>
      {rpg === 'Gaiden' && (
        <label style={{ flex: '0 1 200px' }}>Gaiden de qual personagem
          <input className="input" name="gaiden" list="nomes-gaiden" value={gaiden} maxLength={60} required placeholder="Protagonista ou não"
            onChange={(e) => { setGaiden(e.target.value); sugerir('Gaiden', e.target.value); }} />
          <datalist id="nomes-gaiden">{proximos.nomes.map((n) => <option key={n} value={n} />)}</datalist>
        </label>
      )}
      <label style={{ flex: '0 1 110px' }}>Número<input className="input" type="number" min={1} name="numero" value={numero} onChange={(e) => setNumero(e.target.value)} required /></label>
    </>
  );
}
