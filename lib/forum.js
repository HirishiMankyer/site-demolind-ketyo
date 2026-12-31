// Fórum: emojis de reação e textos comuns
export const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🔥', '🤔', '👏', '🎉', '👀'];
export const ORDENS = [['recentes', 'Atividade recente'], ['novos', 'Mais novos'], ['comentados', 'Mais comentados'], ['curtidos', 'Mais reações']];
export const quando = (d) => {
  const m = Math.round((Date.now() - new Date(d)) / 60000);
  if (m < 1) return 'agora'; if (m < 60) return `há ${m} min`; if (m < 1440) return `há ${Math.round(m / 60)} h`;
  if (m < 10080) return `há ${Math.round(m / 1440)} d`;
  return new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
};
export const textoSpoiler = (t) => (t?.spoiler_rpg ? `Spoiler${t.spoiler_rpg ? ` do ${t.spoiler_rpg}` : ''}${t.spoiler_cap ? ` até o Capítulo ${t.spoiler_cap}` : ''}` : null);
export const faltaSql = (m) => (/forum_|criar_topico|comentar_forum|reagir_forum/.test(m || '') && /function|relation|schema|does not exist/i.test(m || '') ? 'O Fórum ainda não foi ativado (falta rodar o forum.sql no Supabase).' : m);
