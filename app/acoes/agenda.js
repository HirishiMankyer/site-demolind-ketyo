'use server';
import { revalidatePath } from 'next/cache';
import { clienteServidor } from '../../lib/supabase/server';
import { getViewer, ehNarrador } from '../../lib/viewer';

import { RPGS } from '../../lib/rpgs';

function lerForm(form) {
  const rpg = String(form.get('rpg'));
  const titulo = String(form.get('titulo') || '').trim();
  const quando = String(form.get('quando') || '');
  const descricao = String(form.get('descricao') || '').trim().slice(0, 1000);
  const gaiden_de = rpg === 'Gaiden' ? String(form.get('gaiden_de') || '').trim().slice(0, 60) || null : null;
  if (rpg === 'Gaiden' && !gaiden_de) return { erro: 'Diga de qual personagem é o Gaiden.' };
  if (!RPGS.includes(rpg)) return { erro: 'Escolha o RPG.' };
  if (!titulo) return { erro: 'Dê um título à sessão.' };
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(quando)) return { erro: 'Escolha a data e a hora.' };
  const inicio = new Date(quando + ':00-03:00'); // horário de Brasília
  if (isNaN(inicio)) return { erro: 'Data inválida.' };
  return { campos: { rpg, gaiden_de, titulo: titulo.slice(0, 120), inicio: inicio.toISOString(), descricao } };
}

async function narrador() {
  const v = await getViewer();
  if (!ehNarrador(v)) throw new Error('Só o Narrador marca sessões.');
  return { v, sb: await clienteServidor() };
}

export async function salvarSessao(_, form) {
  try {
    const { v, sb } = await narrador();
    const r = lerForm(form);
    if (r.erro) return r;
    const id = form.get('id');
    if (!id && new Date(r.campos.inicio) < new Date()) return { erro: 'Essa data já passou.' };
    const { error } = id
      ? await sb.from('agenda').update(r.campos).eq('id', Number(id))
      : await sb.from('agenda').insert({ ...r.campos, criado_por: v.id });
    if (error) return { erro: error.message };
    revalidatePath('/sessoes'); revalidatePath('/');
    return { ok: id ? 'Sessão atualizada. Todos foram avisados se a data mudou.' : 'Sessão marcada. Todos foram avisados e receberão lembretes 1 dia e 1 hora antes.' };
  } catch (e) { return { erro: e.message }; }
}

export async function cancelarSessao(id) {
  try {
    const { sb } = await narrador();
    const { error } = await sb.from('agenda').delete().eq('id', Number(id));
    if (error) return { erro: error.message };
    revalidatePath('/sessoes'); revalidatePath('/');
    return { ok: true };
  } catch (e) { return { erro: e.message }; }
}
