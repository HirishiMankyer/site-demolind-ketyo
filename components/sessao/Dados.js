'use client';
import { useRef, useState } from 'react';
import { useFora } from '../../lib/useFora';

const RAPIDOS = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100'];

// Botão 🎲 com a janelinha de rolagem.
export default function Dados({ liberado, souNarrador, pers, rolar, compacto = false }) {
  const [aberto, setAberto] = useState(false);
  const [expr, setExpr] = useState('d20');
  const [motivo, setMotivo] = useState('');
  const [quem, setQuem] = useState(pers[0] || '');
  const [rolando, setRolando] = useState(false);
  const pode = souNarrador || liberado;
  const caixa = useRef(null);
  useFora(aberto, () => setAberto(false), caixa);
  const ir = async (e) => {
    setRolando(true);
    const ok = await rolar(e || expr, souNarrador ? null : quem, motivo);
    setRolando(false);
    if (ok) { setMotivo(''); setAberto(false); }
  };
  return (
    <span className="dados-wrap" ref={caixa}>
      <button type="button" className={compacto ? 'comp-ico' : 'btn'} disabled={!pode} aria-expanded={aberto} onClick={() => setAberto(!aberto)}
        title={pode ? 'Rolar dados' : 'O Narrador ainda não liberou os dados'} aria-label="Rolar dados">🎲</button>
      {aberto && pode && (
        <div className="dados-pop" role="dialog" aria-label="Rolar dados">
          <div className="row" style={{ gap: 4 }}>
            {RAPIDOS.map((d) => <button key={d} className="btn" disabled={rolando} onClick={() => ir(d)}>{d}</button>)}
          </div>
          <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: 'nowrap' }}>
            <input className="input" value={expr} onChange={(e) => setExpr(e.target.value)} placeholder="2d6+3" aria-label="Dados" style={{ width: 90 }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ir(); } }} />
            <input className="input" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={120} placeholder="Para quê? (opcional)" aria-label="Motivo" style={{ flex: 1, minWidth: 0 }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ir(); } }} />
            <button className="btn primary" disabled={rolando || !expr.trim()} onClick={() => ir()}>Rolar</button>
          </div>
          {!souNarrador && pers.length > 1 && (
            <label className="small" style={{ display: 'block', marginTop: 8 }}>Quem rola <select value={quem} onChange={(e) => setQuem(e.target.value)}>{pers.map((n) => <option key={n}>{n}</option>)}</select></label>
          )}
          <p className="small muted" style={{ margin: '8px 0 0' }}>Formato: d20, 2d6, 2d6+3 (até 20 dados). O resultado aparece para todos na cena.</p>
        </div>
      )}
    </span>
  );
}
