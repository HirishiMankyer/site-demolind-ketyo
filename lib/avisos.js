// Tipos de aviso que cada pessoa pode ligar ou desligar, separados por assunto.
// quem: 'narrador' | 'equipe' | 'jogador' (jogador, equipe ou quem tem protagonista) | 'nao_narrador' | (vazio = todos)
// padrao: false = desligado até a pessoa ligar
export const GRUPOS_AVISO = [
  ['wikis', 'Wikis, Biblioteca e comentários'],
  ['sessoes', 'Sessões'],
  ['noticias', 'Notícias e Extras'],
  ['forum', 'Fórum'],
  ['outros', 'Conta e equipe']
];
export const TIPOS_AVISO = [
  { k: 'wiki_nova', t: 'Wikis novas (ou reveladas)', grupo: 'wikis' },
  { k: 'wiki_atualizada', t: 'Wikis atualizadas', grupo: 'wikis' },
  { k: 'wiki_oculta', t: 'Wiki oculta citada num A.N.', grupo: 'wikis', quem: 'narrador' },
  { k: 'capitulo_novo', t: 'Capítulos novos na Biblioteca (e versões revisadas)', grupo: 'wikis', rpgs: 'biblioteca' },
  { k: 'comentario', t: 'Respostas aos meus comentários nas wikis e nos capítulos (e nas conversas em que respondi)', grupo: 'wikis' },
  { k: 'sessao_agendada', t: 'Sessões marcadas, remarcadas ou canceladas', grupo: 'sessoes' },
  { k: 'lembrete_sessao', t: 'Lembretes das sessões (1 dia antes, 1 hora antes e no começo)', grupo: 'sessoes' },
  { k: 'sessao_pausa', t: 'Sessões pausadas e retomadas (com a data de volta, quando houver)', grupo: 'sessoes', eventos: 'pausa' },
  { k: 'sessao_estado', t: 'Sessões que sigo ou em que jogo: encerradas', grupo: 'sessoes' },
  { k: 'vez', t: 'Sua vez nas sessões (quando o turno chega até você)', grupo: 'sessoes', quem: 'jogador' },
  { k: 'lembrete_acao', t: 'Lembrete de encerrar a ação (quando sua A.N./A.P. fica sem o "-")', grupo: 'sessoes', quem: 'jogador' },
  { k: 'objecao', t: 'Objeções levantadas e concluídas nas sessões em que participo', grupo: 'sessoes', quem: 'jogador' },
  { k: 'sessao_privada', t: 'Mensagens privadas do Narrador nas sessões', tNarrador: 'Mensagens privadas dos membros nas sessões', grupo: 'sessoes' },
  { k: 'sessao_sp', t: 'Mensagens novas no SP das sessões em que sou protagonista', grupo: 'sessoes', quem: 'jogador' },
  { k: 'edicao_pedido', t: 'Edições de mensagens para aprovar', grupo: 'sessoes', quem: 'narrador' },
  { k: 'edicao', t: 'Respostas às minhas edições (aprovadas ou recusadas)', grupo: 'sessoes', quem: 'nao_narrador' },
  { k: 'acao_sessao', t: '🔴 Ações ao vivo das sessões (cada A.N. do Narrador e A.P. dos protagonistas), para acompanhar pelo celular', grupo: 'sessoes', padrao: false },
  { k: 'noticias', t: 'Notícias novas', grupo: 'noticias', canais: 'noticias' },
  { k: 'enquete_fim', t: 'Enquetes perto de encerrar (1 hora antes) e encerradas, com o resultado', grupo: 'noticias' },
  { k: 'extras', t: 'Extras novos', grupo: 'noticias', canais: 'extras' },
  { k: 'forum_novo', t: 'Tópicos novos aprovados', grupo: 'forum' },
  { k: 'forum_resposta', t: 'Comentários nos meus tópicos e respostas aos meus comentários', grupo: 'forum', quem: 'nao_narrador' },
  { k: 'forum_reacao', t: 'Reações aos meus tópicos e comentários (um aviso por tópico ou comentário)', grupo: 'forum', quem: 'nao_narrador', padrao: false },
  { k: 'forum_mencao', t: 'Quando me citam com @nome', grupo: 'forum' },
  { k: 'forum_seguido', t: 'Comentários novos nos tópicos que sigo', grupo: 'forum' },
  { k: 'forum_moderacao', t: 'Meus tópicos aprovados, recusados, fechados ou apagados', grupo: 'forum', quem: 'nao_narrador' },
  { k: 'forum_pendente', t: 'Tópicos esperando aprovação da moderação', grupo: 'forum', quem: 'equipe' },
  { k: 'seguranca', t: '🛡 Alertas de segurança: senha trocada, e-mail tirado ou posto, códigos D.K Guard gerados ou usados', grupo: 'outros', fixo: true },
  { k: 'conta', t: 'Mudanças na minha conta (cargo, protagonistas, nome)', grupo: 'outros' },
  { k: 'denuncia', t: 'Denúncias novas para analisar', grupo: 'outros', quem: 'equipe' },
  { k: 'conta_nova', t: 'Contas novas esperando aprovação', grupo: 'outros', quem: 'equipe' },
  { k: 'automod', t: '🛡 Filtro de palavras: mensagens barradas para analisar (e membros com 3 Avisos)', grupo: 'outros', quem: 'equipe' }
];

export const CANAIS_AVISO = {
  noticias: [['novidades', 'Novidades'], ['mudancas', 'Mudanças'], ['enquetes', 'Enquetes'], ['regulamentos', 'Regulamentos']],
  extras: [['curiosidades', 'Curiosidades'], ['comentarios', 'Comentários'], ['especiais', 'Especiais'], ['sbs', 'SBS']]
};
export const MINUTOS_LEMBRETE = [2, 5, 10];
// Quais avisos de pausa receber (avisos.pausa)
export const EVENTOS_PAUSA = [['pausou', 'Pausada'], ['mudou', 'Data de volta marcada ou mudada'], ['hora', 'Horário da volta definido'], ['hoje', 'Lembrete no dia da volta'], ['retomou', 'Retomada']];

// Salas do Chat e o padrão de cada uma
export const SALAS_AVISO = [
  { k: 'publico', t: 'Chat Público', padrao: 'mencoes' },
  { k: 'protagonistas', t: 'Chat Protagonistas', padrao: 'mencoes', quem: 'jogador' },
  { k: 'editores', t: 'Chat Editores', padrao: 'todas', quem: 'equipe' },
  { k: 'privado', t: 'Conversas privadas', padrao: 'todas' }
];

export function vale(quem, perfil) {
  if (!quem) return true;
  const cargo = perfil?.cargo;
  const equipe = cargo === 'narrador' || cargo === 'editor';
  if (quem === 'narrador') return cargo === 'narrador';
  if (quem === 'equipe') return equipe;
  if (quem === 'nao_narrador') return cargo !== 'narrador';
  if (quem === 'jogador') return equipe || cargo === 'jogador' || (perfil?.protagonistas?.length > 0);
  return true;
}
export const tiposDoMembro = (perfil) => TIPOS_AVISO.filter((x) => vale(x.quem, perfil));
// Os que a pessoa pode ligar e desligar (os alertas de segurança ficam sempre ligados)
export const tiposEscolhiveis = (perfil) => tiposDoMembro(perfil).filter((x) => !x.fixo);

// Onde o aviso aparece: no sino e no aparelho (padrão) ou só no sino, sem tocar.
// avisos.push = { tipo: false }. (O Chat continua com o ajuste próprio por sala.)
const PUSH_DO_TIPO = {};
export const chavePush = (tipo) => PUSH_DO_TIPO[tipo] || tipo;
export const soNoSino = (avisos, tipo) => tipo !== 'seguranca' && (avisos?.push || {})[chavePush(tipo)] === false;
export const salasDoMembro = (perfil) => SALAS_AVISO.filter((x) => vale(x.quem, perfil));

// Horário silencioso: { ativo, de: '23:00', ate: '07:00' } no fuso de Brasília
export function emSilencio(s, quando = new Date()) {
  if (!s?.ativo || !/^\d\d:\d\d$/.test(s.de || '') || !/^\d\d:\d\d$/.test(s.ate || '')) return false;
  const hm = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(quando);
  const [a, b, c] = [hm, s.de, s.ate].map((x) => { const [h, m] = x.split(':').map(Number); return h * 60 + m; });
  if (b === c) return false;
  return b < c ? a >= b && a < c : a >= b || a < c;
}
