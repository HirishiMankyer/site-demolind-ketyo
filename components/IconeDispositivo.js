// Desenho de celular ou computador sobre a foto, no lugar da bolinha verde.
const TEXTO = { celular: 'On-line no celular', computador: 'On-line no computador' };

export default function IconeDispositivo({ dispositivo }) {
  if (!TEXTO[dispositivo]) return null;
  return (
    <span className={`disp-ico disp-${dispositivo}`} title={TEXTO[dispositivo]} aria-label={TEXTO[dispositivo]} role="img">
      {dispositivo === 'celular' ? (
        <svg viewBox="0 0 12 16" aria-hidden="true"><rect x="1.5" y="0.5" width="9" height="15" rx="2" fill="currentColor" /><rect x="3" y="2.5" width="6" height="9.5" rx="0.6" fill="var(--surf)" /><circle cx="6" cy="13.7" r="0.9" fill="var(--surf)" /></svg>
      ) : (
        <svg viewBox="0 0 16 14" aria-hidden="true"><rect x="0.5" y="0.5" width="15" height="10" rx="1.6" fill="currentColor" /><rect x="2" y="2" width="12" height="7" rx="0.6" fill="var(--surf)" /><rect x="6.2" y="10.5" width="3.6" height="2" fill="currentColor" /><rect x="4" y="12.3" width="8" height="1.5" rx="0.7" fill="currentColor" /></svg>
      )}
    </span>
  );
}
