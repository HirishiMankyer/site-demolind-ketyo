// Sons dos avisos, gerados no próprio navegador (não precisa de arquivos).
export const SONS = [
  ['sino', 'Sino'], ['cristal', 'Cristal'], ['harpa', 'Harpa'], ['gongo', 'Gongo'], ['tambor', 'Tambor'], ['pop', 'Bolha'], ['magia', 'Magia'], ['nenhum', 'Sem som']
];
export const CATEGORIAS = [
  ['wikis', 'Wikis (novas, atualizadas e ocultas citadas)', 'cristal'],
  ['biblioteca', 'Biblioteca (capítulos novos)', 'harpa'],
  ['sessoes', 'Sessões (marcadas, lembretes, começando, pausadas e encerradas)', 'sino'],
  ['aovivo', 'Ações ao vivo', 'pop'],
  ['vez', 'Sua vez e lembrete de encerrar a ação', 'magia'],
  ['objecao', 'Objeções e edições', 'tambor'],
  ['conta', 'Minha conta (cargo, protagonistas, nome, segurança)', 'gongo'],
  ['comentarios', 'Respostas aos meus comentários', 'pop'],
  ['noticias', 'Notícias, Extras e enquetes', 'harpa'],
  ['chat', 'Chat e mensagens das sessões (privada e SP)', 'cristal']
];
const DO_TIPO = { wiki_nova: 'wikis', wiki_atualizada: 'wikis', wiki_oculta: 'wikis', capitulo_novo: 'biblioteca', sessao_agendada: 'sessoes', lembrete_sessao: 'sessoes', acao_sessao: 'aovivo', vez: 'vez', objecao: 'objecao', edicao: 'objecao', conta: 'conta', comentario: 'comentarios', chat_mencao: 'chat', chat_msg: 'chat', denuncia: 'objecao', teste: 'sessoes', edicao_pedido: 'objecao', lembrete_acao: 'vez', sessao_estado: 'sessoes', sessao_pausa: 'sessoes', sessao_privada: 'chat', sessao_sp: 'chat', noticias: 'noticias', extras: 'noticias', conta_nova: 'conta', forum_novo: 'comentarios', forum_resposta: 'comentarios', forum_mencao: 'chat', forum_seguido: 'comentarios', forum_moderacao: 'conta', forum_pendente: 'objecao', enquete_fim: 'noticias', forum_reacao: 'comentarios', seguranca: 'conta', automod: 'objecao' };
export const categoriaDe = (tipo) => DO_TIPO[tipo] || 'sessoes';
export const somDe = (sons, tipo) => { const c = categoriaDe(tipo); return (sons || {})[c] || CATEGORIAS.find((x) => x[0] === c)?.[2] || 'sino'; };

let ctx = null;
function audio() {
  if (typeof window === 'undefined') return null;
  try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; } catch { return null; }
}
function nota(a, freq, ini, dur, { tipo = 'sine', vol = 0.25, ate = null } = {}) {
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + ini;
  o.type = tipo; o.frequency.setValueAtTime(freq, t); if (ate) o.frequency.exponentialRampToValueAtTime(ate, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
}
export function tocar(som) {
  const a = audio(); if (!a || !som || som === 'nenhum') return;
  switch (som) {
    case 'sino': nota(a, 880, 0, 1.2, { vol: 0.22 }); nota(a, 1760, 0, 0.6, { vol: 0.06 }); break;
    case 'cristal': nota(a, 1568, 0, 0.35, { vol: 0.18 }); nota(a, 2093, 0.12, 0.6, { vol: 0.16 }); break;
    case 'harpa': [523, 659, 784, 1047].forEach((f, i) => nota(a, f, i * 0.07, 0.7, { tipo: 'triangle', vol: 0.18 })); break;
    case 'gongo': nota(a, 110, 0, 2, { vol: 0.35 }); nota(a, 165, 0, 1.6, { vol: 0.12 }); nota(a, 233, 0.02, 1.2, { vol: 0.06 }); break;
    case 'tambor': nota(a, 160, 0, 0.25, { vol: 0.5, ate: 50 }); nota(a, 160, 0.18, 0.25, { vol: 0.4, ate: 50 }); break;
    case 'pop': nota(a, 600, 0, 0.12, { vol: 0.25, ate: 1200 }); break;
    case 'magia': [988, 1319, 1568, 1976].forEach((f, i) => nota(a, f, i * 0.05, 0.35, { vol: 0.1 })); nota(a, 2637, 0.22, 0.8, { vol: 0.08 }); break;
    default: nota(a, 880, 0, 0.5);
  }
}
