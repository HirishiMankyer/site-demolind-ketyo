'use server';
import { redirect } from 'next/navigation';
import { clienteServidor } from '../../lib/supabase/server';
import { getViewer, ehNarrador } from '../../lib/viewer';

// 0 = sem limite de ausência; vazio = 30 min
const lerAusencia = (form) => { const t = String(form.get('ausencia') ?? '').trim(); const n = Math.round(Number(t)); return t === '' || !Number.isFinite(n) ? 30 : Math.max(0, Math.min(1440, n)); };

export async function criarCapitulo(_, form) {
  const v = await getViewer();
  if (!ehNarrador(v)) return { erro: 'Só o Narrador cria capítulos.' };
  const sb = await clienteServidor();
  const protagonistas = form.getAll('prot').map((x) => { const [perfil, ...n] = String(x).split('|'); return { perfil, nome: n.join('|') }; });
  const { data, error } = await sb.rpc('criar_capitulo', {
    p_rpg: String(form.get('rpg')), p_numero: Number(form.get('numero')), p_titulo: String(form.get('titulo') || '').trim(),
    p_protagonistas: protagonistas, p_ausencia: lerAusencia(form), p_gaiden: String(form.get('gaiden') || '').trim() || null
  });
  if (error) return { erro: error.message };
  await ligarAgenda(sb, data, form);
  redirect(`/sessoes/${data}`);
}

// Liga o capítulo à sessão marcada (a escolhida, ou a do mesmo RPG e número perto de agora).
async function ligarAgenda(sb, capitulo, form) {
  try {
    const id = Number(form.get('agenda'));
    if (id) { await sb.from('agenda').update({ capitulo }).eq('id', id); return; }
    const rpg = String(form.get('rpg')), gaiden = String(form.get('gaiden') || '').trim() || null, numero = Number(form.get('numero'));
    let q = sb.from('agenda').update({ capitulo }).is('capitulo', null).eq('rpg', rpg).eq('numero', numero)
      .gte('inicio', new Date(Date.now() - 12 * 3600e3).toISOString()).lte('inicio', new Date(Date.now() + 12 * 3600e3).toISOString());
    q = gaiden && rpg === 'Gaiden' ? q.eq('gaiden_de', gaiden) : q;
    await q;
  } catch {}
}
