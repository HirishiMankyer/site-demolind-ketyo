'use server';
import { revalidatePath } from 'next/cache';
import { clienteServidor, clienteAdmin } from '../../lib/supabase/server';
import { getViewer, ehNarrador } from '../../lib/viewer';

const refrescar = (id) => { revalidatePath('/equipe/lixeira'); revalidatePath('/biblioteca'); revalidatePath('/sessoes'); revalidatePath('/'); if (id) { revalidatePath(`/biblioteca/${id}`); revalidatePath(`/sessoes/${id}`); } };

export async function restaurar(tipo, id, numero = null) {
  const v = await getViewer();
  if (!ehNarrador(v)) return { erro: 'Só o Narrador.' };
  const sb = await clienteServidor();
  const { error } = await sb.rpc('restaurar_da_lixeira', { p_tipo: tipo, p_id: Number(id), p_numero: numero == null ? null : Number(numero) });
  if (error) return { erro: error.message };
  refrescar(id);
  return { ok: true };
}

export async function apagarDeVez(tipo, id, numero = null) {
  const v = await getViewer();
  if (!ehNarrador(v)) return { erro: 'Só o Narrador.' };
  const sb = await clienteServidor();
  const { data, error } = await sb.rpc('apagar_de_vez', { p_tipo: tipo, p_id: Number(id), p_numero: numero == null ? null : Number(numero) });
  if (error) return { erro: error.message };
  const admin = clienteAdmin();
  if (admin && data?.length) await admin.storage.from('capitulos').remove(data);
  refrescar(id);
  return { ok: true };
}
