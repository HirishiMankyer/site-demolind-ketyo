import 'server-only';
import { clienteServidor } from './supabase/server';
import { RPGS } from './agenda';

export async function capitulosRecentes(porRpg = 5) {
  const sb = await clienteServidor();
  if (!sb) return [];
  const grupos = await Promise.all(RPGS.map(async (rpg) => {
    const { data } = await sb.from('capitulos').select('id, rpg, numero, titulo, estado, tipo, encerrado_em, criado_em').eq('rpg', rpg).order('numero', { ascending: false }).limit(porRpg);
    return { rpg, lista: data || [] };
  }));
  return grupos.filter((g) => g.lista.length);
}

export async function proximosNumeros() {
  const sb = await clienteServidor();
  const out = {};
  for (const rpg of RPGS) {
    const { data } = await sb.from('capitulos').select('numero').eq('rpg', rpg).order('numero', { ascending: false }).limit(1);
    out[rpg] = (data?.[0]?.numero || 0) + 1;
  }
  return out;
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
  const { data } = await sb.from('perfis').select('id, nome, foto_url, cargo');
  return Object.fromEntries((data || []).map((p) => [p.id, { nome: p.nome, foto_url: p.foto_url, cargo: p.cargo }]));
}

// Mapa termo → página para os links automáticos nas mensagens.
export function termosDaWiki(w) {
  const termos = Object.fromEntries(w.linker.map);
  return { termos, ocultas: [...w.linker.ocultas] };
}
