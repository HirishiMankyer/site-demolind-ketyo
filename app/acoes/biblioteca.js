'use server';
import { revalidatePath } from 'next/cache';
import { clienteServidor, clienteAdmin } from '../../lib/supabase/server';
import { getViewer, ehNarrador } from '../../lib/viewer';
import { conferirDocx } from '../../lib/wiki';

// Depois que o navegador envia o .docx, confere o arquivo e registra no capítulo.
export async function registrarCapitulo({ modo, caminho, nomeArquivo, capitulo, rpg, numero, titulo, gaiden }) {
  try {
    const v = await getViewer();
    if (!ehNarrador(v)) return { erro: 'Só o Narrador envia capítulos.' };
    const admin = clienteAdmin();
    if (!admin) return { erro: 'Falta a chave secreta do Supabase no Vercel.' };
    const { data: blob, error: e1 } = await admin.storage.from('capitulos').download(caminho);
    if (e1) return { erro: 'O arquivo não chegou ao servidor: ' + e1.message };
    try { await conferirDocx(Buffer.from(await blob.arrayBuffer())); }
    catch (err) { await admin.storage.from('capitulos').remove([caminho]); return { erro: 'Não consegui ler este .docx: ' + err.message }; }
    const sb = await clienteServidor();
    if (modo === 'narracao') {
      const { data, error } = await sb.rpc('publicar_narracao', { p_rpg: rpg, p_numero: Number(numero), p_titulo: String(titulo || '').trim(), p_arquivo: caminho, p_nome_arquivo: nomeArquivo, p_gaiden: gaiden || null });
      if (error) { await admin.storage.from('capitulos').remove([caminho]); return { erro: error.message }; }
      revalidatePath('/biblioteca'); revalidatePath('/sessoes');
      return { ok: true, id: data };
    }
    const { data, error } = await sb.rpc('registrar_revisao', { p_capitulo: Number(capitulo), p_arquivo: caminho, p_nome_arquivo: nomeArquivo });
    if (error) return { erro: error.message };
    revalidatePath(`/biblioteca/${capitulo}`); revalidatePath('/biblioteca');
    return { ok: true, numero: data };
  } catch (e) { return { erro: e.message }; }
}

export async function restaurarCapitulo(capitulo, numero) {
  const v = await getViewer();
  if (!ehNarrador(v)) return { erro: 'Só o Narrador.' };
  const sb = await clienteServidor();
  const { error } = await sb.rpc('restaurar_versao_capitulo', { p_capitulo: Number(capitulo), p_numero: Number(numero) });
  if (error) return { erro: error.message };
  revalidatePath(`/biblioteca/${capitulo}`);
  return { ok: true };
}

export async function editarCapitulo(_, form) {
  const v = await getViewer();
  if (!ehNarrador(v)) return { erro: 'Só o Narrador.' };
  const sb = await clienteServidor();
  const id = Number(form.get('id'));
  const { error } = await sb.rpc('editar_capitulo', {
    p_id: id, p_rpg: String(form.get('rpg')), p_gaiden: String(form.get('gaiden') || '').trim() || null,
    p_numero: Number(form.get('numero')), p_titulo: String(form.get('titulo') || '').trim()
  });
  if (error) return { erro: error.message };
  revalidatePath(`/biblioteca/${id}`); revalidatePath('/biblioteca'); revalidatePath('/sessoes');
  return { ok: 'Capítulo atualizado.' };
}

export async function excluirCapitulo(id) {
  const v = await getViewer();
  if (!ehNarrador(v)) return { erro: 'Só o Narrador.' };
  const sb = await clienteServidor();
  const { data, error } = await sb.rpc('excluir_capitulo', { p_id: Number(id) });
  if (error) return { erro: error.message };
  const admin = clienteAdmin();
  if (admin && data?.length) await admin.storage.from('capitulos').remove(data);
  revalidatePath('/biblioteca'); revalidatePath('/sessoes'); revalidatePath('/');
  return { ok: true };
}

export async function excluirVersaoCapitulo(capitulo, numero) {
  const v = await getViewer();
  if (!ehNarrador(v)) return { erro: 'Só o Narrador.' };
  const sb = await clienteServidor();
  const { data, error } = await sb.rpc('excluir_versao_capitulo', { p_capitulo: Number(capitulo), p_numero: Number(numero) });
  if (error) return { erro: error.message };
  const admin = clienteAdmin();
  if (admin && data) await admin.storage.from('capitulos').remove([data]);
  revalidatePath(`/biblioteca/${capitulo}`);
  return { ok: true };
}
