// Listas para o editor de condições e efeitos (NPCs, falas, objetos, lugares, conversas, protagonistas, capítulos)
export async function opcoesCondicoes(sb) {
  const [ob, lo, np, fa, re, pr, ca, cv] = await Promise.all([
    sb.from('mundo_objetos').select('id, nome, local').order('nome'),
    sb.from('mundo_locais').select('id, nome').order('nome'),
    sb.from('mundo_npcs').select('id, nome, icone, local').order('nome'),
    sb.from('mundo_falas').select('id, npc, titulo, texto').order('npc').order('ordem').order('id'),
    sb.from('mundo_respostas').select('id, fala, texto').order('fala').order('ordem').order('id'),
    sb.from('protagonistas').select('id, nome').order('nome'),
    sb.from('capitulos').select('id, rpg, numero, titulo').eq('estado', 'encerrado').is('apagado_em', null).order('rpg').order('numero'),
    sb.from('mundo_conversas').select('id, titulo, local').order('titulo')
  ]);
  return { objetos: ob.data || [], locais: lo.data || [], npcs: np.data || [], falas: fa.data || [], respostas: re.data || [], protagonistas: pr.data || [], capitulos: ca.data || [], conversas: cv.data || [] };
}
