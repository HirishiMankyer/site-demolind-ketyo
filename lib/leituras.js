import 'server-only';
import { cache } from 'react';
import { clienteServidor } from './supabase/server';
import { getViewer } from './viewer';
import { lerVersao } from './wiki';
import { secoesDe, mudancas } from './secoes';

// Leituras de quem está vendo: { slug: linha }.
export const minhasLeituras = cache(async () => {
  const v = await getViewer();
  if (!v) return null;
  const sb = await clienteServidor();
  const { data } = await sb.from('leituras').select('*').eq('perfil', v.id);
  return Object.fromEntries((data || []).map((l) => [l.slug, l]));
});

// Estado da leitura de uma página para as marcas da árvore e listas.
export const progressoDe = (l) => (l ? (typeof l.progresso === 'number' ? l.progresso : (l.inteira ? 100 : Math.round(100 * l.secoes.length / Math.max(1, l.total_secoes)))) : 0);

export function estadoLeitura(l, page) {
  if (!l) return null;
  if (l.versao < page.versao) return 'atualizada';
  return progressoDe(l) >= 100 ? 'inteira' : 'parcial';
}

export function marcasDeLeitura(leituras, pages) {
  if (!leituras) return null;
  const m = {};
  for (const p of pages) { const e = estadoLeitura(leituras[p.slug], p); if (e) m[p.slug] = e; }
  return m;
}

// Para a página aberta: seções que continuam lidas e o que mudou desde a leitura.
export async function leituraDaPagina(w, page, blocks) {
  const todas = await minhasLeituras();
  if (!todas) return { ativo: false };
  const l = todas[page.slug];
  const agora = secoesDe(blocks).lista;
  if (!l) return { ativo: true, versao: page.versao, lidas: [], progresso: 0 };
  if (l.versao === page.versao) return { ativo: true, versao: page.versao, lidas: l.secoes, progresso: progressoDe(l) };
  let mudou = [];
  try {
    const antiga = await lerVersao(w, page, l.versao);
    if (antiga) mudou = mudancas(secoesDe(antiga.data.blocks).lista, agora);
  } catch { /* versão antiga indisponível */ }
  // a wiki foi atualizada: a leitura recomeça do zero
  return { ativo: true, versao: page.versao, lidas: [], progresso: 0, desde: { versao: l.versao, inteira: progressoDe(l) >= 100, mudou } };
}
