// Lista de RPGs do site e o nome mostrado de cada capítulo.
export const RPGS = ['RPG W.E.', 'RPG P.S.', 'RPG C100', 'Gaiden'];
// Os RPGs de verdade. O Gaiden não é um RPG à parte: é uma subcategoria de histórias (eventos anteriores,
// histórias paralelas…) com protagonistas de qualquer RPG — por isso protagonista nenhum é "do Gaiden".
export const RPGS_PRINCIPAIS = ['RPG W.E.', 'RPG P.S.', 'RPG C100'];
export const GAIDEN = 'Gaiden';
export const rotuloRpg = (c) => (c?.rpg === 'Gaiden' && c.gaiden_de ? `Gaiden de ${c.gaiden_de}` : c?.rpg || '');
export const chaveRpg = (c) => rotuloRpg(c);
