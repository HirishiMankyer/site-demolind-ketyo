// Conferência do filtro de palavras antes de enviar (Chat, Fórum, comentários).
// Devolve o motivo quando a mensagem tem um termo proibido; null quando pode enviar.
// O banco também barra a mensagem; esta conferência é o que registra para a equipe e silencia, quando for o caso.
export async function barradoPeloFiltro(sb, onde, ...textos) {
  const texto = textos.filter(Boolean).join('\n');
  if (!sb || !texto.trim()) return null;
  try {
    const { data, error } = await sb.rpc('filtro_conferir', { p_onde: onde, p_texto: texto, p_link: typeof location !== 'undefined' ? location.pathname + location.search : null });
    if (error) return null; // sem o SQL do filtro, segue normal
    return data?.msg || null;
  } catch { return null; }
}
