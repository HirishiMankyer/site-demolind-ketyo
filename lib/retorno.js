// Data de volta de uma sessão pausada ("sexta, 08/01 às 20:00" / indeterminada)
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export function textoRetorno(c, curto = false) {
  if (!c?.retorno_dia) return curto ? 'volta indeterminada' : 'Data de retorno indeterminada.';
  const [a, m, d] = c.retorno_dia.split('-').map(Number);
  const dia = new Date(Date.UTC(a, m - 1, d, 12));
  const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const amanha = new Date(Date.now() + 864e5).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const nome = c.retorno_dia === hoje ? 'hoje' : c.retorno_dia === amanha ? 'amanhã' : `${DIAS[dia.getUTCDay()]}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
  const hora = c.retorno_hora ? ` às ${c.retorno_hora.slice(0, 5)}` : '';
  return curto ? `volta ${nome}${hora}` : `Volta ${nome}${hora}.`;
}
