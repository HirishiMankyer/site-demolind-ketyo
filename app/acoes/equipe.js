'use server';
import { revalidatePath } from 'next/cache';
import { clienteServidor } from '../../lib/supabase/server';
import { getViewer, ehEquipe, ehNarrador } from '../../lib/viewer';

// Alterações que a equipe faz em outro membro. As regras finais ficam no banco.
export async function alterarMembro(_, form) {
  const v = await getViewer();
  if (!ehEquipe(v)) return { erro: 'Apenas a equipe.' };
  const sb = await clienteServidor();
  const id = String(form.get('id'));
  const { data: atual } = await sb.from('perfis').select('*').eq('id', id).single();
  if (!atual) return { erro: 'Membro não encontrado.' };
  const campos = {};
  const nome = String(form.get('nome') || '').trim();
  if (nome && nome !== atual.nome) {
    if (nome.length < 2 || nome.length > 40) return { erro: 'O nome precisa ter entre 2 e 40 caracteres.' };
    campos.nome = nome;
  }
  const travado = form.get('nome_travado') === 'on';
  if (travado !== atual.nome_travado && !campos.nome) campos.nome_travado = travado;
  if (ehNarrador(v) && atual.cargo !== 'narrador') {
    const cargo = String(form.get('cargo') || atual.cargo);
    if (['editor', 'jogador', 'leitor'].includes(cargo)) campos.cargo = cargo;
    campos.protagonistas = [...new Set(String(form.get('protagonistas') || '').split(',').map((x) => x.trim()).filter(Boolean))];
    campos.no_rpg_desde = form.get('no_rpg_desde') ? String(form.get('no_rpg_desde')) : null;
    if (cargo === 'jogador' && !campos.no_rpg_desde && !atual.no_rpg_desde) campos.no_rpg_desde = new Date().toISOString().slice(0, 10);
  }
  if (ehNarrador(v) && atual.cargo === 'narrador' && id === v.id) {
    campos.protagonistas = [...new Set(String(form.get('protagonistas') || '').split(',').map((x) => x.trim()).filter(Boolean))];
    campos.no_rpg_desde = form.get('no_rpg_desde') ? String(form.get('no_rpg_desde')) : null;
  }
  for (const k of Object.keys(campos)) if (JSON.stringify(campos[k]) === JSON.stringify(atual[k])) delete campos[k];
  if (!Object.keys(campos).length) return { ok: 'Nada mudou.' };
  const { error } = await sb.from('perfis').update(campos).eq('id', id);
  if (error) return { erro: error.message };
  revalidatePath('/equipe/membros'); revalidatePath(`/membros/${id}`);
  return { ok: campos.nome ? 'Salvo. O nome foi travado e o membro será avisado.' : 'Salvo.' };
}
