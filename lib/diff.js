// Diferença palavra a palavra entre duas versões de uma mensagem.
export function diferenca(antigo, novo) {
  const a = String(antigo).split(/(\s+)/), b = String(novo).split(/(\s+)/);
  if (a.length * b.length > 400000) return { antes: [{ t: antigo, tipo: 'del' }], depois: [{ t: novo, tipo: 'add' }] };
  const n = a.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const antes = [], depois = [];
  let i = 0, j = 0;
  const push = (arr, t, tipo) => { const u = arr[arr.length - 1]; if (u && u.tipo === tipo) u.t += t; else arr.push({ t, tipo }); };
  while (i < n && j < m) {
    if (a[i] === b[j]) { push(antes, a[i], 'igual'); push(depois, b[j], 'igual'); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) push(antes, a[i++], 'del');
    else push(depois, b[j++], 'add');
  }
  while (i < n) push(antes, a[i++], 'del');
  while (j < m) push(depois, b[j++], 'add');
  return { antes, depois };
}
