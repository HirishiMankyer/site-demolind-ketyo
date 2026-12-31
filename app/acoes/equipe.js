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
  const { data: atual } = await sb.from('perfis').select('id, nome, nome_travado, cargo, protagonistas, no_rpg_desde').eq('id', id).single();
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
    campos.no_rpg_desde = form.get('no_rpg_desde') ? String(form.get('no_rpg_desde')) : null;
    if (cargo === 'jogador' && !campos.no_rpg_desde && !atual.no_rpg_desde) campos.no_rpg_desde = new Date().toISOString().slice(0, 10);
  }
  if (ehNarrador(v) && atual.cargo === 'narrador' && id === v.id) {
    campos.no_rpg_desde = form.get('no_rpg_desde') ? String(form.get('no_rpg_desde')) : null;
  }
  // Protagonistas: escolhidos entre os cadastrados na aba Protagonistas (no máximo 3).
  let mudouProt = false;
  if (ehNarrador(v) && form.get('prot_lista') === '1') {
    const escolhidos = form.getAll('prot').map(Number).filter(Boolean);
    if (escolhidos.length > 3) return { erro: 'Um jogador controla no máximo 3 protagonistas.' };
    const { data: dele } = await sb.from('protagonistas').select('id').eq('jogador', id).eq('ativo', true);
    const atuais = (dele || []).map((x) => x.id);
    const tirar = atuais.filter((x) => !escolhidos.includes(x));
    const por = escolhidos.filter((x) => !atuais.includes(x));
    if (tirar.length) { const { error } = await sb.from('protagonistas').update({ jogador: null }).in('id', tirar); if (error) return { erro: error.message }; }
    if (por.length) { const { error } = await sb.from('protagonistas').update({ jogador: id }).in('id', por); if (error) return { erro: error.message }; }
    mudouProt = tirar.length + por.length > 0;
  }
  for (const k of Object.keys(campos)) if (JSON.stringify(campos[k]) === JSON.stringify(atual[k])) delete campos[k];
  if (!Object.keys(campos).length) { if (mudouProt) { revalidatePath('/equipe/membros'); revalidatePath('/protagonistas'); return { ok: 'Protagonistas salvos.' }; } return { ok: 'Nada mudou.' }; }
  const { error } = await sb.from('perfis').update(campos).eq('id', id);
  if (error) return { erro: error.message };
  revalidatePath('/equipe/membros'); revalidatePath(`/membros/${id}`); revalidatePath('/protagonistas');
  return { ok: campos.nome ? 'Salvo. O nome foi travado e o membro será avisado.' : 'Salvo.' };
}

// Narrador: trocar o cargo direto pela lista de on-line.
export async function mudarCargo(id, cargo) {
  const v = await getViewer();
  if (!ehNarrador(v)) return { erro: 'Só o Narrador muda cargos.' };
  if (!['editor', 'jogador', 'leitor'].includes(cargo)) return { erro: 'Cargo inválido.' };
  const sb = await clienteServidor();
  const { data: atual } = await sb.from('perfis').select('cargo, no_rpg_desde').eq('id', id).single();
  if (!atual) return { erro: 'Membro não encontrado.' };
  if (atual.cargo === 'narrador') return { erro: 'O cargo do Narrador não muda por aqui.' };
  const campos = { cargo };
  if (cargo === 'jogador' && !atual.no_rpg_desde) campos.no_rpg_desde = new Date().toISOString().slice(0, 10);
  const { error } = await sb.from('perfis').update(campos).eq('id', id);
  if (error) return { erro: error.message };
  revalidatePath('/equipe/membros'); revalidatePath('/membros');
  return { ok: true };
}
