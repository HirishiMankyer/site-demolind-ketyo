import 'server-only';
import { clienteServidor } from './supabase/server';
import { RPGS, rotuloRpg } from './rpgs.js';

// Grupos de capítulos por RPG (o Gaiden separado por personagem), na ordem da lista de RPGs.
export function agruparCapitulos(lista, limite = Infinity, ordem = 'desc') {
  const grupos = new Map();
  for (const c of lista) { const k = rotuloRpg(c); if (!grupos.has(k)) grupos.set(k, { rpg: k, base: c.rpg, gaiden: c.gaiden_de || '', lista: [] }); grupos.get(k).lista.push(c); }
  const pos = (g) => RPGS.indexOf(g.base);
  return [...grupos.values()]
    .map((g) => ({ ...g, lista: g.lista.sort((x, y) => (ordem === 'desc' ? y.numero - x.numero : x.numero - y.numero)).slice(0, limite) }))
    .sort((x, y) => pos(x) - pos(y) || x.gaiden.localeCompare(y.gaiden, 'pt-BR'));
}

export async function capitulosRecentes(porRpg = 5) {
  const sb = await clienteServidor();
  if (!sb) return [];
  const { data } = await sb.from('capitulos').select('id, rpg, gaiden_de, numero, titulo, estado, tipo, encerrado_em, criado_em, retorno_dia, retorno_hora').order('numero', { ascending: false }).limit(2000);
  return agruparCapitulos(data || [], porRpg);
}

// Próximo número livre de cada RPG e de cada Gaiden (por personagem), e nomes para sugerir.
export async function proximosNumeros() {
  const sb = await clienteServidor();
  const [{ data }, { data: prots }] = await Promise.all([
    sb.from('capitulos').select('rpg, gaiden_de, numero'),
    sb.from('protagonistas').select('nome')
  ]);
  const rpgs = Object.fromEntries(RPGS.map((r) => [r, 1])), gaiden = {};
  for (const c of data || []) {
    if (c.rpg === 'Gaiden') gaiden[c.gaiden_de] = Math.max(gaiden[c.gaiden_de] || 1, c.numero + 1);
    else rpgs[c.rpg] = Math.max(rpgs[c.rpg] || 1, c.numero + 1);
  }
  const nomes = [...new Set([...(prots || []).map((p) => p.nome), ...Object.keys(gaiden)])].filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  return { rpgs, gaiden, nomes };
}

// Jogadores e os protagonistas que cada um controla (para criar o capítulo).
export async function jogadoresComProtagonistas() {
  const sb = await clienteServidor();
  const [{ data: perfis }, { data: prots }] = await Promise.all([
    sb.from('perfis').select('id, nome, protagonistas').order('nome'),
    sb.from('protagonistas').select('nome, rpg, jogador').eq('ativo', true)
  ]);
  const rpgDe = Object.fromEntries((prots || []).map((p) => [p.nome, p.rpg]));
  return (perfis || []).filter((p) => p.protagonistas?.length).map((p) => ({ perfil: p.id, nome: p.nome, protagonistas: p.protagonistas, rpgs: Object.fromEntries(p.protagonistas.map((n) => [n, rpgDe[n] || null])) }));
}

export async function membrosMapa() {
  const sb = await clienteServidor();
  if (!sb) return {};
  const { data } = await sb.from('perfis').select('id, nome, foto_url, cargo, protagonistas');
  return Object.fromEntries((data || []).map((p) => [p.id, { nome: p.nome, foto_url: p.foto_url, cargo: p.cargo, protagonistas: p.protagonistas || [] }]));
}

// Mapa termo → página para os links automáticos nas mensagens.
export function termosDaWiki(w) {
  const termos = Object.fromEntries(w.linker.map);
  return { termos, ocultas: [...w.linker.ocultas] };
}
