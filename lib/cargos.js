// Cargos de um membro: o cargo principal e "Jogador" quando ele controla protagonistas (ex.: Editor · Jogador).
const NOMES = { narrador: 'Narrador', editor: 'Editor', jogador: 'Jogador', leitor: 'Leitor' };
export function rotulosCargo(p) {
  if (!p) return [];
  const r = [NOMES[p.cargo] || p.cargo];
  if (p.cargo !== 'jogador' && p.protagonistas?.length) r.push('Jogador');
  return r.filter((x) => x && x !== 'Leitor' || r.length === 1);
}
export const rotuloCargo = (p) => rotulosCargo(p).join(' · ');
