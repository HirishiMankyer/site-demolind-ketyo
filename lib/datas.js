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

// "25/12/2026 às 16:00" (o horário só aparece se estiver no texto)
export function dataHoraCurta(s) {
  const m = (s || '').toLowerCase().match(/(\d{1,2}):(\d{2})/);
  const d = dataCurta(s);
  return d && m ? `${d} às ${m[1].padStart(2, '0')}:${m[2]}` : d;
}

// Data do site (ISO) por extenso, no horário de Brasília: "02 de Novembro de 2026, às 22:00"
const MESES_M = MESES.map((m) => m[0].toUpperCase() + m.slice(1));
const partesBR = (iso) => { const d = new Date(new Date(iso).getTime() - 3 * 3600 * 1000); const z = (n) => String(n).padStart(2, '0'); return { d, z }; };
export function dataPorExtenso(iso) {
  if (!iso) return '';
  const { d, z } = partesBR(iso);
  return `${z(d.getUTCDate())} de ${MESES_M[d.getUTCMonth()]} de ${d.getUTCFullYear()}, às ${z(d.getUTCHours())}:${z(d.getUTCMinutes())}`;
}
export function dataHoraSite(iso) {
  if (!iso) return '';
  const { d, z } = partesBR(iso);
  return `${z(d.getUTCDate())}/${z(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} às ${z(d.getUTCHours())}:${z(d.getUTCMinutes())}`;
}

// Quando a wiki foi postada/atualizada PARA O PÚBLICO (datas do site). Páginas antigas sem essas datas usam o que está no .docx.
// Os valores ficam no horário de Brasília (como no texto do .docx).
export function ultimaAtualizacao(p) {
  if (p.publicadaEm) {
    const iso = p.atualizadaEm || p.publicadaEm;
    return { valor: new Date(iso).getTime(), tipo: p.atualizadaEm ? 'atualizada' : 'postada', texto: dataHoraSite(iso) };
  }
  const doDocx = dataValor(p.atualizada || p.postada);
  const doSite = p.enviadoEm ? new Date(p.enviadoEm).getTime() - 3 * 3600 * 1000 : 0;
  if (doSite > doDocx) {
    const d = new Date(doSite);
    const z = (n) => String(n).padStart(2, '0');
    return { valor: doSite, tipo: 'atualizada', texto: `${z(d.getUTCDate())}/${z(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} às ${z(d.getUTCHours())}:${z(d.getUTCMinutes())}` };
  }
  return { valor: doDocx, tipo: p.atualizada ? 'atualizada' : 'postada', texto: dataHoraCurta(p.atualizada || p.postada) };
}

// Datas separadas para as listas da Wiki: quando foi postada e quando foi atualizada pela última vez.
const textoDeValor = (v) => { const d = new Date(v); const z = (n) => String(n).padStart(2, '0'); return `${z(d.getUTCDate())}/${z(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} às ${z(d.getUTCHours())}:${z(d.getUTCMinutes())}`; };
export function dataPostada(p) {
  if (p.publicadaEm) return { valor: new Date(p.publicadaEm).getTime() - 3 * 3600 * 1000, texto: dataHoraSite(p.publicadaEm) };
  const v = dataValor(p.postada);
  return { valor: v, texto: v ? dataHoraCurta(p.postada) : '' };
}
// null quando a wiki nunca foi atualizada depois de postada
export function dataAtualizada(p) {
  const post = dataPostada(p).valor;
  if (p.publicadaEm) return p.atualizadaEm ? { valor: new Date(p.atualizadaEm).getTime() - 3 * 3600 * 1000, texto: dataHoraSite(p.atualizadaEm) } : null;
  const doDocx = dataValor(p.atualizada);
  const doSite = p.enviadoEm ? new Date(p.enviadoEm).getTime() - 3 * 3600 * 1000 : 0;
  const v = Math.max(doDocx, doSite);
  if (!v || v <= post) return null;
  return { valor: v, texto: v === doDocx ? dataHoraCurta(p.atualizada) : textoDeValor(v) };
}
