// Como o capítulo foi feito: na sessão (com protagonistas, ao vivo) ou narrado (sem a presença ativa deles)
export const FEITO = { sessao: 'Sessão', narrado: 'Narrado' };
export const feitoDe = (c) => c?.feito_como || (c?.tipo === 'narracao' ? 'narrado' : 'sessao');
export const DICA_FEITO = { sessao: 'Feito numa sessão, com os protagonistas.', narrado: 'Narrado fora da sessão, sem a presença ativa dos protagonistas.' };
