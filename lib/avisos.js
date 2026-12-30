// Tipos de aviso que cada pessoa pode ligar ou desligar. O 3º item, quando false, é desligado por padrão.
export const TIPOS_AVISO = [
  ['wiki_nova', 'Wikis novas (ou reveladas)'],
  ['wiki_atualizada', 'Wikis atualizadas'],
  ['capitulo_novo', 'Capítulos novos na Biblioteca (e versões revisadas)'],
  ['sessao_agendada', 'Sessões marcadas, remarcadas ou canceladas'],
  ['lembrete_sessao', 'Lembretes das sessões (1 dia antes, 1 hora antes e no começo)'],
  ['vez', 'Sua vez nas sessões (quando o turno chega até você)'],
  ['objecao', 'Objeções levantadas nas sessões em que participo'],
  ['edicao', 'Edições de mensagens (pedidos e decisões)'],
  ['lembrete_acao', 'Lembrete de encerrar a ação (2 minutos depois da sua A.N./A.P. sem o "-")'],
  ['wiki_oculta', 'Wiki oculta citada num A.N. (só o Narrador)'],
  ['conta', 'Mudanças na minha conta (cargo, protagonistas, nome)'],
  ['comentario', 'Respostas aos meus comentários (e às conversas em que respondi)'],
  ['noticias', 'Notícias novas (Novidades, Mudanças, Enquetes, Regulamentos)'],
  ['extras', 'Extras novos (Curiosidades, Comentários, SBS)'],
  ['denuncia', 'Denúncias novas para analisar (só a equipe)'],
  ['acao_sessao', '🔴 Ações ao vivo das sessões (cada A.N. do Narrador e A.P. dos protagonistas), para acompanhar pelo celular', false]
];
