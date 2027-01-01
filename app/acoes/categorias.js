'use server';
import { revalidateTag } from 'next/cache';
import { clienteAdmin } from '../../lib/supabase/server';
import { getViewer, ehNarrador } from '../../lib/viewer';
import { categoriasAtuais, loadWiki, pageFolders } from '../../lib/wiki';
import { listaPastas } from '../../lib/pastas';

const nomeOk = (s) => String(s || '').replace(/[\/\\]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 40);

// Limpa o que veio do navegador antes de gravar
function limpar(c) {
  const pastas = [...new Set((c.pastas || []).map(nomeOk).filter(Boolean))].slice(0, 40);
  // caminho válido: começa numa categoria da lista, até 6 níveis
  const caminhoOk = (x) => { const ps = String(x || '').split('/').map(nomeOk).filter(Boolean).slice(0, 6); return ps.length && pastas.includes(ps[0]) ? ps.join('/') : null; };
  const subpastas = {};
  for (const [k, v] of Object.entries(c.subpastas || {})) { const pai = caminhoOk(k); if (!pai) continue; const l = [...new Set((v || []).map(nomeOk).filter(Boolean))].slice(0, 40); if (l.length) subpastas[pai] = l; }
  const mapa = (m, chaveOk = (k) => String(k).slice(0, 120)) => Object.fromEntries(Object.entries(m || {}).map(([k, v]) => [chaveOk(k), caminhoOk(v)]).filter(([k, v]) => k && v).slice(0, 2000));
  const renomes = Object.fromEntries(Object.entries(c.renomes || {}).map(([k, v]) => [String(k).slice(0, 90), String(v).slice(0, 90)]).filter(([k, v]) => k && v && k !== v).slice(0, 500));
  // páginas: uma pasta (texto) ou várias (lista), sem limite
  const paginas = {};
  for (const [k, v] of Object.entries(c.paginas || {}).slice(0, 2000)) {
    const l = [...new Set(listaPastas(v).map(caminhoOk).filter(Boolean))].slice(0, 100);
    if (k && l.length) paginas[String(k).slice(0, 120)] = l.length === 1 ? l[0] : l;
  }
  return { pastas, subpastas, subcategorias: mapa(c.subcategorias), paginas, renomes };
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

// Define todas as pastas de uma página (lista vazia = volta à pasta que o .docx indica)
export async function definirPastas(nome, pastas) {
  try {
    const c = await categoriasAtuais();
    const paginas = { ...(c.paginas || {}) };
    const l = listaPastas(pastas);
    if (l.length) paginas[nome] = l; else delete paginas[nome];
    return await gravar({ ...c, paginas });
  } catch (e) { return { erro: e.message }; }
}

// Compatível com o botão antigo: uma pasta só (vazio = a do .docx)
export async function moverPagina(nome, pasta) { return definirPastas(nome, pasta ? [pasta] : []); }

// Várias páginas de uma vez.
// modo 'mover': só nesta pasta · 'adicionar': mais esta pasta · 'tirar': sai desta pasta · pasta vazia: volta à do .docx
export async function moverPaginas(nomes, pasta, modo = 'mover') {
  try {
    const lista = [...new Set((nomes || []).map(String))].slice(0, 2000);
    if (!lista.length) return { erro: 'Escolha pelo menos uma página.' };
    const c = await categoriasAtuais();
    const paginas = { ...(c.paginas || {}) };
    const w = modo === 'mover' || !pasta ? null : await loadWiki('equipe');
    const atuais = (n) => { const p = w?.pages.find((x) => x.name === n); return p ? pageFolders(p, c) : listaPastas(paginas[n]); };
    for (const n of lista) {
      if (!pasta) { delete paginas[n]; continue; }
      let l = modo === 'adicionar' ? [...atuais(n), pasta] : modo === 'tirar' ? atuais(n).filter((x) => x !== pasta) : [pasta];
      l = listaPastas(l);
      if (l.length) paginas[n] = l; else delete paginas[n];
    }
    return await gravar({ ...c, paginas });
  } catch (e) { return { erro: e.message }; }
}

// Pastas de várias páginas de uma vez: { "Nome da página": ["Terminologia/Witsis", …] }
// Lista vazia = a página volta à pasta que o .docx indica.
export async function definirPastasVarias(mapa) {
  try {
    const entradas = Object.entries(mapa || {}).slice(0, 2000);
    if (!entradas.length) return { ok: true };
    const c = await categoriasAtuais();
    const paginas = { ...(c.paginas || {}) };
    for (const [nome, pastas] of entradas) {
      const l = listaPastas(pastas);
      if (l.length) paginas[String(nome)] = l; else delete paginas[String(nome)];
    }
    return await gravar({ ...c, paginas });
  } catch (e) { return { erro: e.message }; }
}
