'use server';
import { revalidatePath } from 'next/cache';
import { clienteServidor } from '../../lib/supabase/server';
import { getViewer, ehNarrador } from '../../lib/viewer';

import { RPGS } from '../../lib/rpgs';

function lerForm(form) {
  const rpg = String(form.get('rpg'));
  const numero = Number(form.get('numero'));
  const titulo_capitulo = String(form.get('titulo_capitulo') || '').trim().slice(0, 160);
  const quando = String(form.get('quando') || '');
  const descricao = String(form.get('descricao') || '').trim().slice(0, 1000);
  const gaiden_de = rpg === 'Gaiden' ? String(form.get('gaiden') || '').trim().slice(0, 60) || null : null;
  if (rpg === 'Gaiden' && !gaiden_de) return { erro: 'Diga de qual personagem é o Gaiden.' };
  if (!RPGS.includes(rpg)) return { erro: 'Escolha o RPG.' };
  if (!Number.isInteger(numero) || numero < 1) return { erro: 'Diga o número do capítulo.' };
  const titulo = `Capítulo ${numero}` + (titulo_capitulo ? ` · ${titulo_capitulo}` : '');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(quando)) return { erro: 'Escolha a data e a hora.' };
  const inicio = new Date(quando + ':00-03:00'); // horário de Brasília
  if (isNaN(inicio)) return { erro: 'Data inválida.' };
  const protagonistas = form.getAll('prot').map((x) => { const [perfil, ...n] = String(x).split('|'); return { perfil, nome: n.join('|') }; });
  const ta = String(form.get('ausencia') ?? '').trim(); const na = Math.round(Number(ta));
  const ausencia_min = ta === '' || !Number.isFinite(na) ? 30 : Math.max(0, Math.min(1440, na));
  return { campos: { ausencia_min, protagonistas, rpg, gaiden_de, numero, titulo_capitulo: titulo_capitulo || null, titulo: titulo.slice(0, 120), inicio: inicio.toISOString(), descricao } };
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
    if (error && /ausencia_min/.test(error.message)) return { erro: 'Falta rodar o ausencia.sql no Supabase.' };
    if (error && /numero|titulo_capitulo|protagonistas/.test(error.message)) return { erro: /protagonistas/.test(error.message) ? 'Falta rodar o agenda-protagonistas.sql no Supabase.' : 'Falta rodar o agenda-capitulo.sql no Supabase.' };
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
