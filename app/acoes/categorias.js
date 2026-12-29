'use server';
import { revalidateTag } from 'next/cache';
import { clienteAdmin } from '../../lib/supabase/server';
import { getViewer, ehNarrador } from '../../lib/viewer';
import { categoriasAtuais } from '../../lib/wiki';

const nomeOk = (s) => String(s || '').replace(/[\/\\]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 40);

// Limpa o que veio do navegador antes de gravar
function limpar(c) {
  const pastas = [...new Set((c.pastas || []).map(nomeOk).filter(Boolean))].slice(0, 40);
  const subpastas = {};
  for (const p of pastas) { const l = [...new Set((c.subpastas?.[p] || []).map(nomeOk).filter(Boolean))].slice(0, 40); if (l.length) subpastas[p] = l; }
  const caminhoOk = (x) => { const [t, s] = String(x || '').split('/'); return pastas.includes(t) ? (s ? `${t}/${nomeOk(s)}` : t) : null; };
  const mapa = (m, chaveOk = (k) => String(k).slice(0, 120)) => Object.fromEntries(Object.entries(m || {}).map(([k, v]) => [chaveOk(k), caminhoOk(v)]).filter(([k, v]) => k && v).slice(0, 2000));
  const renomes = Object.fromEntries(Object.entries(c.renomes || {}).map(([k, v]) => [String(k).slice(0, 90), String(v).slice(0, 90)]).filter(([k, v]) => k && v && k !== v).slice(0, 500));
  return { pastas, subpastas, subcategorias: mapa(c.subcategorias), paginas: mapa(c.paginas), renomes };
}

async function gravar(conf) {
  const v = await getViewer();
  if (!ehNarrador(v)) return { erro: 'Só o Narrador muda as categorias.' };
  const sb = clienteAdmin();
  if (!sb) return { erro: 'Sem conexão com o banco.' };
  const limpo = limpar(conf);
  if (!limpo.pastas.length) return { erro: 'Deixe pelo menos uma categoria.' };
  const { error } = await sb.from('site_textos').upsert({ chave: 'wiki_categorias', texto: JSON.stringify(limpo), atualizado_em: new Date().toISOString(), atualizado_por: v.id }, { onConflict: 'chave' });
  if (error) return { erro: /site_textos/.test(error.message) ? 'Falta rodar o chat-2.sql no Supabase.' : error.message };
  revalidateTag('wiki', { expire: 0 });
  return { ok: true, conf: limpo };
}

export async function salvarCategorias(conf) {
  try { return await gravar(conf); } catch (e) { return { erro: e.message }; }
}

// Move uma página para uma pasta (vazio = volta à pasta que o .docx indica)
export async function moverPagina(nome, pasta) {
  try {
    const c = await categoriasAtuais();
    const paginas = { ...(c.paginas || {}) };
    if (pasta) paginas[nome] = pasta; else delete paginas[nome];
    return await gravar({ ...c, paginas });
  } catch (e) { return { erro: e.message }; }
}

// Move várias páginas de uma vez (pasta vazia = cada uma volta à pasta que o .docx indica)
export async function moverPaginas(nomes, pasta) {
  try {
    const lista = [...new Set((nomes || []).map(String))].slice(0, 2000);
    if (!lista.length) return { erro: 'Escolha pelo menos uma página.' };
    const c = await categoriasAtuais();
    const paginas = { ...(c.paginas || {}) };
    for (const n of lista) { if (pasta) paginas[n] = pasta; else delete paginas[n]; }
    return await gravar({ ...c, paginas });
  } catch (e) { return { erro: e.message }; }
}
