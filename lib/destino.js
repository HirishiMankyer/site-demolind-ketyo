// Destino depois de entrar: só caminhos do próprio site ("/wiki", "/forum/3?x=1").
// Barra endereços de fora ("https://…", "//site", "/\site"), "javascript:" e caracteres de controle.
export function destinoSeguro(v, padrao = '/') {
  const t = String(v ?? '').trim();
  if (!t || t.length > 500 || !t.startsWith('/') || t.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(t)) return padrao;
  try {
    const u = new URL(t, 'https://dk.invalid');
    if (u.origin !== 'https://dk.invalid') return padrao;
    return u.pathname + u.search + u.hash;
  } catch { return padrao; }
}
