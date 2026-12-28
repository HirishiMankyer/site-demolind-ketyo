import 'server-only';
import { clienteServidor } from './supabase/server';
import { slugify } from './slug';
import { RPGS } from './agenda';

export async function listarProtagonistas() {
  const sb = await clienteServidor();
  if (!sb) return [];
  const { data, error } = await sb.from('protagonistas').select('*').order('nome');
  if (error) { console.error('protagonistas:', error.message); return []; }
  return data;
}

// Em quantos capítulos de sessão cada protagonista esteve, e o último.
export async function participacoes() {
  const sb = await clienteServidor();
  if (!sb) return {};
  const { data } = await sb.from('capitulos').select('id, rpg, numero, titulo, protagonistas, tipo').eq('tipo', 'sessao').order('numero');
  const m = {};
  for (const c of data || []) for (const p of c.protagonistas || []) {
    const x = (m[p.nome] = m[p.nome] || { total: 0, ultimo: null });
    x.total += 1;
    if (!x.ultimo || c.numero > x.ultimo.numero) x.ultimo = c;
  }
  return m;
}

// Introdução da ficha: a seção "Introdução" da wiki do personagem (ou o primeiro parágrafo).
export function introducaoDe(w, p) {
  const page = w.bySlug[p.wiki || slugify(p.nome)];
  if (!page) return { texto: p.introducao || '', pagina: null };
  if (p.introducao) return { texto: p.introducao, pagina: page };
  const b = page.blocks;
  const i = b.findIndex((x) => /^h[1-3]$/.test(x.kind) && slugify(x.text).startsWith('introducao'));
  let partes = [];
  if (i >= 0) for (let k = i + 1; k < b.length && b[k].kind !== 'h1' && !(b[k].kind === b[i].kind); k++) { if (b[k].kind === 'p' && b[k].text) partes.push(b[k].text); }
  if (!partes.length) { const p1 = b.find((x) => x.kind === 'p' && x.text); if (p1) partes = [p1.text]; }
  let texto = partes.join('\n\n');
  if (texto.length > 700) { const corte = texto.lastIndexOf('. ', 700); texto = texto.slice(0, corte > 300 ? corte + 1 : 700).trimEnd() + (corte > 300 ? '' : '…'); }
  return { texto, pagina: page };
}

export const agruparPorRpg = (lista) => RPGS.map((rpg) => ({ rpg, lista: lista.filter((p) => p.rpg === rpg) })).filter((g) => g.lista.length);

// Nomes da aba Protagonistas (atuais e ex) para escolher os presentes num capítulo.
export async function nomesProtagonistas() {
  const sb = await clienteServidor();
  if (!sb) return [];
  const { data } = await sb.from('protagonistas').select('nome, rpg, ativo').order('ativo', { ascending: false }).order('nome');
  return data || [];
}
