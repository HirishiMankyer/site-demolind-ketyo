'use server';
import { revalidateTag } from 'next/cache';
import { clienteServidor, clienteAdmin } from '../../lib/supabase/server';
import { getViewer, ehEquipe, ehNarrador } from '../../lib/viewer';
import { arquivosDoRepositorio, conferirDocx, slugify } from '../../lib/wiki';
import { definirPastasVarias } from './categorias';

const atualizar = () => revalidateTag('wiki', { expire: 0 });

async function equipe() {
  const v = await getViewer();
  if (!ehEquipe(v)) throw new Error('Apenas a equipe.');
  return { v, sb: await clienteServidor() };
}

// Garante que a página tenha linha no banco (as que vieram do repositório ganham a versão 1).
async function adotar(sb, slug) {
  const { data } = await sb.from('wiki_paginas').select('slug').eq('slug', slug).maybeSingle();
  if (data) return true;
  const repo = arquivosDoRepositorio().find((r) => r.slug === slug);
  if (!repo) return false;
  const { error } = await sb.rpc('adotar_pagina_do_repositorio', { p_slug: slug, p_nome: repo.name, p_arquivo: repo.file });
  if (error) throw new Error(error.message);
  return true;
}

// Depois que o navegador envia o .docx ao Storage, registra a versão.
// novaPagina: cria a página (o nome vem do nome do arquivo).
export async function registrarVersao({ slug, caminho, nomeArquivo, rascunho, novaPagina, estado, notas = '' }) {
  try {
    const { v, sb } = await equipe();
    const admin = clienteAdmin();
    if (!admin) return { erro: 'Falta a chave secreta do Supabase no Vercel.' };
    if (!caminho.startsWith(`${slug}/`)) return { erro: 'Caminho de arquivo inválido.' };
    const { data: blob, error: e1 } = await admin.storage.from('wiki').download(caminho);
    if (e1) return { erro: 'O arquivo não chegou ao servidor: ' + e1.message };
    try { await conferirDocx(Buffer.from(await blob.arrayBuffer())); }
    catch (err) { await admin.storage.from('wiki').remove([caminho]); return { erro: 'Não consegui ler este .docx: ' + err.message }; }

    if (novaPagina) {
      const nome = nomeArquivo.replace(/\.docx$/i, '').normalize('NFC').trim();
      if (slugify(nome) !== slug) return { erro: 'Nome do arquivo inválido.' };
      // uma página do repositório que foi apagada pode ser criada de novo
      const apagada = (await admin.from('wiki_apagadas').select('slug').eq('slug', slug).maybeSingle()).data;
      const existe = (!apagada && arquivosDoRepositorio().some((r) => r.slug === slug)) || (await sb.from('wiki_paginas').select('slug').eq('slug', slug).maybeSingle()).data;
      if (existe) return { erro: `Já existe a página "${nome}". Abra-a e use "Enviar nova versão".` };
      const est = ehNarrador(v) && ['publicada', 'oculta', 'rascunho'].includes(estado) ? estado : 'rascunho';
      const { error } = await sb.from('wiki_paginas').insert({ slug, nome, estado: est, versao_atual: 1 });
      if (error) return { erro: error.message };
      const { error: e2 } = await sb.from('wiki_versoes').insert({ slug, numero: 1, arquivo: caminho, nome_arquivo: nomeArquivo, rascunho: false, enviado_por: v.id });
      if (e2) return { erro: e2.message };
      if (apagada) await admin.from('wiki_apagadas').delete().eq('slug', slug);
      atualizar();
      return { ok: true, slug };
    }

    if (!(await adotar(sb, slug))) return { erro: 'Página não encontrada.' };
    const { data: ult } = await sb.from('wiki_versoes').select('numero').eq('slug', slug).order('numero', { ascending: false }).limit(1);
    const numero = (ult?.[0]?.numero || 0) + 1;
    const nt = String(notas || '').trim().slice(0, 6000) || null;
    let { error } = await sb.from('wiki_versoes').insert({ slug, numero, arquivo: caminho, nome_arquivo: nomeArquivo, rascunho: !!rascunho, enviado_por: v.id, ...(nt ? { notas: nt } : {}) });
    if (error && nt && /notas/.test(error.message)) ({ error } = await sb.from('wiki_versoes').insert({ slug, numero, arquivo: caminho, nome_arquivo: nomeArquivo, rascunho: !!rascunho, enviado_por: v.id }));
    if (error) return { erro: error.message };
    if (!rascunho) {
      const { error: e3 } = await sb.from('wiki_paginas').update({ versao_atual: numero }).eq('slug', slug);
      if (e3) return { erro: e3.message };
    }
    atualizar();
    return { ok: true, numero };
  } catch (err) { return { erro: err.message }; }
}

// Torna uma versão a atual (publica um rascunho ou restaura uma versão antiga).
export async function tornarAtual(slug, numero) {
  try {
    const { sb } = await equipe();
    await adotar(sb, slug);
    const { error } = await sb.from('wiki_versoes').update({ rascunho: false }).eq('slug', slug).eq('numero', numero);
    if (error) return { erro: error.message };
    const { error: e2 } = await sb.from('wiki_paginas').update({ versao_atual: numero }).eq('slug', slug);
    if (e2) return { erro: e2.message };
    atualizar();
    return { ok: true };
  } catch (err) { return { erro: err.message }; }
}

export async function mudarEstado(slug, estado) {
  try {
    const v = await getViewer();
    if (!ehNarrador(v)) return { erro: 'Só o Narrador publica ou oculta uma página.' };
    if (!['publicada', 'oculta', 'rascunho'].includes(estado)) return { erro: 'Estado inválido.' };
    const sb = await clienteServidor();
    await adotar(sb, slug);
    const { error } = await sb.from('wiki_paginas').update({ estado }).eq('slug', slug);
    if (error) return { erro: error.message };
    atualizar();
    return { ok: true };
  } catch (err) { return { erro: err.message }; }
}

export async function salvarApelidos(slug, texto) {
  try {
    const { sb } = await equipe();
    await adotar(sb, slug);
    const apelidos = [...new Set(String(texto || '').split(',').map((x) => x.trim()).filter(Boolean))].slice(0, 30)
      .sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' })); // sempre em ordem alfabética
    const { error } = await sb.from('wiki_paginas').update({ apelidos }).eq('slug', slug);
    if (error) return { erro: error.message };
    atualizar();
    return { ok: true };
  } catch (err) { return { erro: err.message }; }
}

// Notas "o que mudou" de uma versão
export async function salvarNotas(slug, numero, notas) {
  try {
    const { sb } = await equipe();
    const { error } = await sb.rpc('salvar_notas_wiki', { p_slug: slug, p_numero: Number(numero), p_notas: String(notas || '') });
    if (error) return { erro: /salvar_notas_wiki/.test(error.message) ? 'Falta rodar o wiki-datas-e-apagadas.sql no Supabase.' : error.message };
    atualizar();
    return { ok: true };
  } catch (err) { return { erro: err.message }; }
}

// Apaga wikis de vez (só o Narrador): versões, arquivos, notificações, leituras, visitas e comentários.
// Também tira as páginas das pastas escolhidas em Categorias.
export async function apagarWikis(paginas) {
  try {
    const v = await getViewer();
    if (!ehNarrador(v)) return { erro: 'Só o Narrador apaga wikis.' };
    const lista = (paginas || []).filter((p) => p && p.slug).slice(0, 500);
    if (!lista.length) return { erro: 'Escolha pelo menos uma página.' };
    const sb = await clienteServidor();
    const admin = clienteAdmin();
    const feitas = [], erros = [];
    for (const p of lista) {
      const { data, error } = await sb.rpc('apagar_wiki', { p_slug: String(p.slug), p_nome: String(p.nome || p.slug) });
      if (error) { erros.push(`${p.nome || p.slug}: ${/apagar_wiki/.test(error.message) ? 'falta rodar o apagar-wiki.sql no Supabase' : error.message}`); continue; }
      if (admin && data?.length) await admin.storage.from('wiki').remove(data);
      feitas.push(p);
    }
    if (feitas.length) {
      await definirPastasVarias(Object.fromEntries(feitas.filter((p) => p.nome).map((p) => [p.nome, []])));
      atualizar();
    }
    return { ok: true, apagadas: feitas.length, erros };
  } catch (err) { return { erro: err.message }; }
}
