// Em que aparelho a pessoa está: 'celular' (inclui tablet e o app Android) ou 'computador'.
export function dispositivoAtual() {
  if (typeof navigator === 'undefined') return null;
  const m = navigator.userAgentData?.mobile;
  if (typeof m === 'boolean' && m) return 'celular';
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(ua)) return 'celular';
  if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return 'celular'; // iPad se passa por Mac
  return 'computador';
}

// O mesmo, a partir do "user-agent" que o navegador manda ao servidor
export const dispositivoDoUA = (ua) => (!ua ? null : /Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(ua) ? 'celular' : 'computador');
