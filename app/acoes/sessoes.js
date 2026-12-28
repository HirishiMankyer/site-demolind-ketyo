'use server';
import { redirect } from 'next/navigation';
import { clienteServidor } from '../../lib/supabase/server';
import { getViewer, ehNarrador } from '../../lib/viewer';

export async function criarCapitulo(_, form) {
  const v = await getViewer();
  if (!ehNarrador(v)) return { erro: 'Só o Narrador cria capítulos.' };
  const sb = await clienteServidor();
  const protagonistas = form.getAll('prot').map((x) => { const [perfil, ...n] = String(x).split('|'); return { perfil, nome: n.join('|') }; });
  const { data, error } = await sb.rpc('criar_capitulo', {
    p_rpg: String(form.get('rpg')), p_numero: Number(form.get('numero')), p_titulo: String(form.get('titulo') || '').trim(),
    p_protagonistas: protagonistas, p_ausencia: Number(form.get('ausencia')) || 30, p_gaiden: String(form.get('gaiden') || '').trim() || null
  });
  if (error) return { erro: error.message };
  redirect(`/sessoes/${data}`);
}
