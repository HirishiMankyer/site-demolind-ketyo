const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// "25 de Dezembro de 2026, às 16:00" → número para ordenar
export function dataValor(s) {
  const m = (s || '').toLowerCase().match(/(\d{1,2})\s+de\s+([a-zç]+)\s+de\s+(\d{4})(?:.*?(\d{1,2}):(\d{2}))?/);
  if (!m) return 0;
  const mes = MESES.indexOf(m[2]);
  return Date.UTC(Number(m[3]), mes < 0 ? 0 : mes, Number(m[1]), Number(m[4] || 0), Number(m[5] || 0));
}

export function dataCurta(s) {
  const v = dataValor(s);
  if (!v) return '';
  const d = new Date(v);
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
}
