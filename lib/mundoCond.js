// Condições das falas e respostas do Mundo (usado no editor e nas ações; sem nada do servidor)
export const TURNOS = { madrugada: 'Madrugada', manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' };

// Tipos de condição que o editor oferece (iguais aos que o banco confere em mundo_condicoes_ok)
export const CONDICOES = {
  quem: 'Quem chega',
  examinou: 'Examinou um objeto',
  ouviu: 'Ouviu uma fala',
  respondeu: 'Escolheu uma resposta',
  falou_com: 'Já falou com um NPC',
  visitou: 'Visitou um lugar',
  leu_wiki: 'Leu uma wiki',
  leu_capitulo: 'Leu um capítulo',
  turno: 'Turno (horário de Brasília)'
};
export const MODOS_QUEM = { protagonista: 'É o protagonista…', exceto: 'Qualquer um, menos o protagonista…', qualquer: 'Qualquer protagonista', visitante: 'Só visitantes (leitores)' };

// Limpa a lista de condições que chega do editor
export function limparCondicoes(lista) {
  if (!Array.isArray(lista)) return [];
  const out = [];
  for (const c of lista.slice(0, 12)) {
    if (!c || !CONDICOES[c.tipo]) continue;
    const x = { tipo: c.tipo };
    if (c.nao) x.nao = true;
    if (c.tipo === 'quem') {
      if (!MODOS_QUEM[c.modo]) continue;
      x.modo = c.modo;
      if (c.modo === 'protagonista' || c.modo === 'exceto') { if (!(Number(c.id) > 0)) continue; x.id = Math.round(Number(c.id)); }
    } else if (c.tipo === 'turno') {
      if (!TURNOS[c.valor]) continue;
      x.valor = c.valor;
    } else if (c.tipo === 'leu_wiki') {
      const s = String(c.slug || '').trim().toLowerCase();
      if (!/^[a-z0-9-]{1,120}$/.test(s)) continue;
      x.slug = s;
      if (c.inteira) x.inteira = true;
    } else {
      if (!(Number(c.id) > 0)) continue;
      x.id = Math.round(Number(c.id));
      if (c.tipo === 'leu_capitulo' && c.inteira) x.inteira = true;
    }
    out.push(x);
  }
  return out;
}
