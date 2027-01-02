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
  bisbilhotou: 'Ouviu uma conversa entre NPCs',
  foi_notado: 'Foi notado ouvindo uma conversa',
  vezes: 'Fez algo um número de vezes',
  humor: 'Humor de um NPC',
  leu_wiki: 'Leu uma wiki',
  leu_capitulo: 'Leu um capítulo',
  turno: 'Turno (horário de Brasília)'
};
export const ALVOS_VEZES = { resposta: 'escolheu a resposta', fala: 'ouviu a fala', objeto: 'examinou o objeto', npc: 'falou com o NPC', conversa: 'ouviu a conversa', notado: 'foi notado na conversa' };
export const EFEITOS = {
  humor: 'Mudar o humor',
  bloquear: 'Não quer mais falar por um tempo',
  desbloquear: 'Volta a falar',
  expulsar: 'Expulsar do lugar'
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
    } else if (c.tipo === 'humor') {
      if (!(Number(c.id) > 0)) continue;
      x.id = Math.round(Number(c.id));
      x.op = c.op === 'menor' ? 'menor' : 'maior';
      x.valor = Math.max(-100, Math.min(100, Math.round(Number(c.valor) || 0)));
    } else if (c.tipo === 'vezes') {
      if (!ALVOS_VEZES[c.alvo] || !(Number(c.id) > 0)) continue;
      x.alvo = c.alvo;
      x.id = Math.round(Number(c.id));
      x.valor = Math.max(1, Math.min(999, Math.round(Number(c.valor) || 1)));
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

// Limpa a lista de efeitos que chega do editor
export function limparEfeitos(lista) {
  if (!Array.isArray(lista)) return [];
  const out = [];
  for (const e of lista.slice(0, 12)) {
    if (!e || !EFEITOS[e.tipo]) continue;
    const x = { tipo: e.tipo };
    if (e.uma_vez) x.uma_vez = true;
    if (e.tipo !== 'expulsar' && Number(e.npc) > 0) x.npc = Math.round(Number(e.npc));
    if (e.tipo === 'humor') {
      x.modo = e.modo === 'definir' ? 'definir' : 'somar';
      x.valor = Math.max(-100, Math.min(100, Math.round(Number(e.valor) || 0)));
    }
    if (e.tipo === 'bloquear') x.valor = Math.max(1, Math.min(10080, Math.round(Number(e.valor) || 30)));
    out.push(x);
  }
  return out;
}

// Rosto do humor, para o diálogo e o editor
export function rostoHumor(h) {
  const v = Number(h) || 0;
  if (v >= 60) return { r: '😄', t: 'muito contente' };
  if (v >= 20) return { r: '🙂', t: 'contente' };
  if (v > -20) return { r: '😐', t: 'normal' };
  if (v > -60) return { r: '😒', t: 'irritado' };
  return { r: '😠', t: 'furioso' };
}
