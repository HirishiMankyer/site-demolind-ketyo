'use client';
import { useState } from 'react';

// Mostra os códigos D.K Guard uma única vez, com copiar e baixar
export default function CodigosGuard({ codigos, titulo = 'Seus códigos D.K Guard', depois, textoDepois = 'Já guardei, continuar' }) {
  const [copiado, setCopiado] = useState(false);
  const [guardou, setGuardou] = useState(false);
  const texto = `Demolind Ketyo — códigos D.K Guard\nCada código serve UMA vez para criar uma senha nova (em "Esqueci a senha").\n\n${codigos.join('\n')}\n`;
  const baixar = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texto], { type: 'text/plain' })); a.download = 'codigos-dk-guard.txt'; a.click(); };
  return (
    <div className="guard-caixa" role="alert">
      <b>🛡 {titulo}</b>
      <p className="small" style={{ margin: '4px 0 8px' }}>Guarde num lugar seguro (anote, tire print ou baixe). <b>Eles só aparecem agora.</b> Se esquecer a senha, cada código serve uma vez para criar uma nova.</p>
      <div className="guard-lista">{codigos.map((c) => <code key={c}>{c}</code>)}</div>
      <div className="row" style={{ gap: 6, marginTop: 8 }}>
        <button type="button" className="btn" onClick={async () => { try { await navigator.clipboard.writeText(texto); setCopiado(true); } catch {} }}>{copiado ? 'Copiado ✓' : 'Copiar'}</button>
        <button type="button" className="btn" onClick={baixar}>⬇ Baixar .txt</button>
      </div>
      {depois && (
        <div style={{ marginTop: 10 }}>
          <label className="check small"><input type="checkbox" checked={guardou} onChange={(e) => setGuardou(e.target.checked)} /> Guardei os códigos</label>
          <a className={`btn primary ${guardou ? '' : 'desligado'}`} aria-disabled={!guardou} href={guardou ? depois : undefined} style={{ marginTop: 6 }}>{textoDepois}</a>
        </div>
      )}
    </div>
  );
}
