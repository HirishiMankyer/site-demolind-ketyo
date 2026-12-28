'use server';
import { revalidatePath } from 'next/cache';
import { clienteServidor } from '../../lib/supabase/server';
import { getViewer } from '../../lib/viewer';
import { TIPOS_AVISO } from '../../lib/avisos';

async function base() {
  const v = await getViewer();
  if (!v) throw new Error('Entre na sua conta primeiro.');
  return { v, sb: await clienteServidor() };
}

export async function salvarAvisos(_, form) {
  try {
    const { v, sb } = await base();
    const avisos = Object.fromEntries(TIPOS_AVISO.map(([k]) => [k, form.get(k) === 'on']));
    const { error } = await sb.from('perfis').update({ avisos }).eq('id', v.id);
    if (error) return { erro: error.message };
    revalidatePath('/notificacoes'); // o formulário volta a mostrar o que foi salvo
    return { ok: 'Preferências salvas.' };
  } catch (e) { return { erro: e.message }; }
}

export async function marcarLidas(ids) {
  try {
    const { v, sb } = await base();
    let q = sb.from('notificacoes').update({ lida: true }).eq('perfil', v.id).eq('lida', false);
    if (Array.isArray(ids)) q = q.in('id', ids.map(Number));
    await q;
    revalidatePath('/notificacoes');
    return { ok: true };
  } catch (e) { return { erro: e.message }; }
}

export async function inscreverPush(sub, aparelho) {
  try {
    const { v, sb } = await base();
    if (!sub?.endpoint?.startsWith('https://') || !sub.keys?.p256dh || !sub.keys?.auth) return { erro: 'Inscrição inválida.' };
    const { error } = await sb.from('push_inscricoes').upsert({ endpoint: sub.endpoint, perfil: v.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth, aparelho: String(aparelho || '').slice(0, 120) });
    if (error) return { erro: error.message };
    return { ok: true };
  } catch (e) { return { erro: e.message }; }
}

export async function removerPush(endpoint) {
  try {
    const { sb } = await base();
    await sb.from('push_inscricoes').delete().eq('endpoint', String(endpoint));
    return { ok: true };
  } catch (e) { return { erro: e.message }; }
}
