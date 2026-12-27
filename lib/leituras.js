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
export function estadoLeitura(l, page) {
  if (!l) return null;
  if (l.versao < page.versao && l.inteira) return 'atualizada';
  return l.inteira && l.versao === page.versao ? 'inteira' : 'parcial';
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
  if (!l) return { ativo: true, versao: page.versao, lidas: [] };
  if (l.versao === page.versao) return { ativo: true, versao: page.versao, lidas: l.secoes };
  let mudou = [];
  try {
    const antiga = await lerVersao(w, page, l.versao);
    if (antiga) mudou = mudancas(secoesDe(antiga.data.blocks).lista, agora);
  } catch { /* versão antiga indisponível */ }
  const ids = new Set(mudou.map((m) => m.id));
  const atuais = new Set(agora.map((s) => s.id));
  return {
    ativo: true, versao: page.versao,
    lidas: l.secoes.filter((id) => atuais.has(id) && !ids.has(id)),
    desde: { versao: l.versao, inteira: l.inteira, mudou }
  };
}
