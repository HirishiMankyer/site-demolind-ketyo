'use server';
import { revalidatePath } from 'next/cache';
import { clienteServidor } from '../../lib/supabase/server';
import { getViewer, ehNarrador } from '../../lib/viewer';

export async function aceitarRegrasSite() {
  const sb = await clienteServidor();
  const { error } = await sb.rpc('aceitar_regras_site');
  if (error) return { erro: error.message };
  revalidatePath('/', 'layout');
  return { ok: true };
}

export async function salvarRegrasSite(texto) {
  const v = await getViewer();
  if (!ehNarrador(v)) return { erro: 'Só o Narrador edita as regras.' };
  const sb = await clienteServidor();
  const { data, error } = await sb.rpc('salvar_regras_site', { p_texto: String(texto || '') });
  if (error) return { erro: error.message };
  revalidatePath('/regras');
  return { ok: `Regras salvas (versão ${data}). Todos os membros vão ler e aceitar de novo.` };
}

export async function salvarTermosFiltro(silenciar, bloquear) {
  const v = await getViewer();
  if (!ehNarrador(v)) return { erro: 'Só o Narrador edita as listas.' };
  const sb = await clienteServidor();
  const lista = (t) => String(t || '').split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
  const { error } = await sb.rpc('salvar_termos_filtro', { p_silenciar: lista(silenciar), p_bloquear: lista(bloquear) });
  if (error) return { erro: error.message };
  revalidatePath('/regras'); revalidatePath('/equipe/avisos');
  return { ok: 'Listas do filtro salvas.' };
}
