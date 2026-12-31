'use server';
import { revalidatePath } from 'next/cache';
import { clienteServidor } from '../../lib/supabase/server';
import { getViewer, ehEquipe } from '../../lib/viewer';

const falta = (m) => (/avisos_membro|dar_aviso|analisar_aviso|anular_aviso/.test(m) ? 'Falta rodar o regras-filtro-avisos.sql no Supabase.' : m);
async function rpc(nome, args) {
  const v = await getViewer();
  if (!ehEquipe(v)) return { erro: 'Só a equipe mexe nos Avisos.' };
  const sb = await clienteServidor();
  const { data, error } = await sb.rpc(nome, args);
  if (error) return { erro: falta(error.message) };
  revalidatePath('/equipe/avisos'); revalidatePath('/equipe/membros');
  return { ok: true, ativos: typeof data === 'number' ? data : null };
}

export async function darAviso(perfil, quantidade, motivo) { return rpc('dar_aviso', { p_perfil: perfil, p_quantidade: Number(quantidade) || 1, p_motivo: motivo }); }
export async function analisarAviso(id, valer, quantidade, motivo) { return rpc('analisar_aviso', { p_id: id, p_valer: !!valer, p_quantidade: Number(quantidade) || 1, p_motivo: motivo || null }); }
export async function anularAviso(id) { return rpc('anular_aviso', { p_id: id }); }
