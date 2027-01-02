// Mundo: tipos, cores, relógio (com a hora de teste da Equipe) e carregamento dos lugares.
import { cookies } from 'next/headers';

export const TIPOS = { planeta: 'Planeta', regiao: 'Região', cidade: 'Cidade', bairro: 'Bairro', rua: 'Rua', edificio: 'Edifício', sala: 'Sala', lugar: 'Lugar' };
export const CORES = { roxo: 'Roxo', 'verde-agua': 'Verde-água', coral: 'Coral', rosa: 'Rosa', azul: 'Azul', verde: 'Verde', ambar: 'Âmbar', cinza: 'Cinza' };
export const LARG = 1000, ALT = 700; // tamanho do quadro do mapa (as áreas usam essas coordenadas)

// Turno pelo horário de Brasília
export function horaBrasilia(d) {
  const p = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'long', day: '2-digit', month: '2-digit' }).formatToParts(d);
  const v = (t) => p.find((x) => x.type === t)?.value;
  return { hora: Number(v('hour')) % 24, minuto: Number(v('minute')), dia: v('weekday'), data: `${v('day')}/${v('month')}` };
}
export function turnoDe(d) {
  const h = horaBrasilia(d).hora;
  if (h < 5) return 'madrugada';
  if (h < 12) return 'manha';
  if (h < 18) return 'tarde';
  return 'noite';
}
export const TURNOS = { madrugada: 'Madrugada', manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' };

// Relógio do Mundo: a hora real, ou a hora de teste que a Equipe escolheu no painel de teste
export async function relogioMundo(equipe) {
  const c = await cookies();
  const teste = equipe ? c.get('dk_mundo_hora')?.value : null;
  const d = teste && !Number.isNaN(Date.parse(teste)) ? new Date(teste) : new Date();
  return { agora: d, teste: !!(teste && equipe), turno: turnoDe(d), ...horaBrasilia(d), comoMembro: equipe && c.get('dk_mundo_membro')?.value === '1' };
}

// Todos os lugares que a pessoa pode ver. Para a Equipe "vendo como membro", esconde os rascunhos.
export async function carregarMundo(sb, { comoMembro = false } = {}) {
  const { data, error } = await sb.from('mundo_locais').select('*').order('ordem').order('nome');
  if (error) return { erro: /mundo_locais/.test(error.message) ? 'Falta rodar o mundo-locais.sql no Supabase.' : error.message, locais: [], byId: {} };
  let locais = data || [];
  if (comoMembro) locais = locais.filter((l) => l.estado === 'publicado');
  const byId = Object.fromEntries(locais.map((l) => [l.id, l]));
  // um lugar só aparece se todos os de cima também aparecem
  const visivel = (l) => { let p = l, n = 0; while (p && p.pai != null && n++ < 60) { p = byId[p.pai]; if (!p) return false; } return true; };
  locais = locais.filter(visivel);
  const porId = Object.fromEntries(locais.map((l) => [l.id, l]));
  const filhos = (id) => locais.filter((l) => (l.pai ?? null) === (id ?? null));
  const caminho = (id) => { const out = []; let p = porId[id], n = 0; while (p && n++ < 60) { out.unshift(p); p = p.pai != null ? porId[p.pai] : null; } return out; };
  return { locais, byId: porId, filhos, caminho };
}

// Com quem a pessoa anda no Mundo: visitante (0) ou um protagonista. A Equipe pode escolher qualquer um (teste).
export async function comoMundo(sb, v, equipe) {
  if (!v) return { como: 0, opcoes: [] };
  const c = await cookies();
  let q = sb.from('protagonistas').select('id, nome, rpg, cor, jogador, ativo').order('nome');
  if (!equipe) q = q.eq('jogador', v.id).eq('ativo', true);
  const { data } = await q;
  const opcoes = (data || []).map((p) => ({ id: p.id, nome: p.nome, rpg: p.rpg, cor: p.cor, meu: p.jogador === v.id }));
  const id = Number(c.get('dk_mundo_como')?.value || 0);
  const como = opcoes.some((p) => p.id === id) ? id : 0;
  return { como, opcoes, nome: como ? opcoes.find((p) => p.id === como)?.nome : 'Visitante' };
}
