// Lista de RPGs do site e o nome mostrado de cada capítulo.
export const RPGS = ['RPG W.E.', 'RPG P.S.', 'RPG C100', 'Gaiden'];
export const rotuloRpg = (c) => (c?.rpg === 'Gaiden' && c.gaiden_de ? `Gaiden de ${c.gaiden_de}` : c?.rpg || '');
export const chaveRpg = (c) => rotuloRpg(c);
