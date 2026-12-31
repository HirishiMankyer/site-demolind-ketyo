'use client';
import { FEITO, DICA_FEITO } from '../../lib/feito';

// "Sessão" ou "Narrado" (controlado ou com name para formulário)
export default function EscolhaFeito({ valor, setValor, padrao }) {
  return (
    <fieldset className="feito-escolha">
      <legend className="small">Como o capítulo foi feito</legend>
      {Object.entries(FEITO).map(([k, t]) => (
        <label key={k} className="check small" title={DICA_FEITO[k]}>
          <input type="radio" name="feito_como" value={k} {...(setValor ? { checked: valor === k, onChange: () => setValor(k) } : { defaultChecked: padrao === k })} />
          <b>{t}</b> <span className="muted">— {DICA_FEITO[k]}</span>
        </label>
      ))}
    </fieldset>
  );
}
