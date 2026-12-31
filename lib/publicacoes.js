// Canais das abas Notícias e Extras
export const CANAIS = {
  noticias: [
    { k: 'novidades', nome: 'Novidades', ico: '✨', desc: 'O que está chegando no site: sistemas, wikis, categorias novas…' },
    { k: 'mudancas', nome: 'Mudanças', ico: '🔄', desc: 'Mudanças de termos na história, sistemas, categorias, cargos…' },
    { k: 'enquetes', nome: 'Enquetes', ico: '📊', desc: 'Votações abertas a todos os membros.' },
    { k: 'regulamentos', nome: 'Regulamentos', ico: '📜', desc: 'Novas regras e regulamentos do site, que todos devem seguir.' }
  ],
  extras: [
    { k: 'curiosidades', nome: 'Curiosidades', ico: '💡', desc: 'Curiosidades da história, dos criadores, dos esquemas…' },
    { k: 'comentarios', nome: 'Comentários', ico: '💬', desc: 'Personagens da história comentando sobre algum tema.' },
    { k: 'especiais', nome: 'Especiais', ico: '🎬', desc: 'Trailers, teasers e outros conteúdos extras da narrativa.' },
    { k: 'sbs', nome: 'SBS', ico: '📮', desc: 'O Narrador responde perguntas de leitores, jogadores e editores.' }
  ]
};
// Canais em que cada publicação é um .docx que se abre no leitor (só o Narrador publica)
export const CANAIS_DOCX = ['especiais', 'sbs'];
export const ABA_DO_CANAL = Object.fromEntries(Object.entries(CANAIS).flatMap(([aba, l]) => l.map((c) => [c.k, aba])));
export const NOME_CANAL = Object.fromEntries(Object.values(CANAIS).flat().map((c) => [c.k, c.nome]));
