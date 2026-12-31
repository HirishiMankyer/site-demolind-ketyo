'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { clienteServidor, clienteAdmin } from '../../lib/supabase/server';
import { getViewer, ehEquipe, ehNarrador } from '../../lib/viewer';

const falta = (m) => (/function|relation|schema cache/i.test(m || '') ? 'Falta rodar o seguranca.sql no Supabase.' : m);
async function base(precisa = 'equipe') {
  const v = await getViewer();
  if (!v || !(precisa === 'narrador' ? ehNarrador(v) : ehEquipe(v))) throw new Error(precisa === 'narrador' ? 'Só o Narrador.' : 'Só a equipe.');
  return { v, sb: await clienteServidor(), admin: clienteAdmin() };
}
const ok = (msg) => { revalidatePath('/equipe', 'layout'); return { ok: msg }; };

// Também bloqueia o login no próprio sistema de contas (derruba quem já estava logado ao renovar)
async function travarLogin(admin, id, duracao) {
  if (!admin) return;
  try { await admin.auth.admin.updateUserById(id, { ban_duration: duracao }); } catch (e) { console.error('ban:', e.message); }
}

export async function aprovarConta(id) {
  try { const { sb } = await base(); const { error } = await sb.rpc('aprovar_conta', { p_perfil: id }); return error ? { erro: falta(error.message) } : ok('Conta aprovada. A pessoa foi avisada.'); }
  catch (e) { return { erro: e.message }; }
}

// Recusar um cadastro que espera aprovação: a conta é apagada (a pessoa pode tentar de novo, a não ser que o e-mail seja bloqueado)
export async function recusarConta(id, bloquear) {
  try {
    const { v, sb, admin } = await base();
    if (!admin) return { erro: 'Falta a chave secreta do Supabase no Vercel.' };
    const { data: k } = await sb.from('contas').select('situacao').eq('perfil', id).maybeSingle();
    if (k?.situacao !== 'pendente') return { erro: 'Esta conta não está esperando aprovação.' };
    const { data: u } = await admin.auth.admin.getUserById(id);
    if (bloquear && u?.user?.email) {
      if (!ehNarrador(v)) return { erro: 'Só o Narrador bloqueia e-mails.' };
      await sb.rpc('bloquear_email', { p_padrao: u.user.email, p_motivo: 'Cadastro recusado', p_bloquear: true });
    }
    await admin.from('registro_equipe').insert({ quem: v.id, tabela: 'contas', op: 'RECUSAR', alvo: id, dono: id, mudou: { nome: [null, u?.user?.user_metadata?.nome || ''] } });
    const { error } = await admin.auth.admin.deleteUser(id);
    return error ? { erro: error.message } : ok('Cadastro recusado e conta apagada.');
  } catch (e) { return { erro: e.message }; }
}

export async function suspenderConta(id, horas, motivo) {
  try {
    const { sb, admin } = await base();
    const { error } = await sb.rpc('suspender_conta', { p_perfil: id, p_horas: Number(horas), p_motivo: motivo || null });
    if (error) return { erro: falta(error.message) };
    await travarLogin(admin, id, `${Number(horas)}h`);
    return ok('Conta suspensa.');
  } catch (e) { return { erro: e.message }; }
}

export async function banirConta(id, motivo, bloquearEmail) {
  try {
    const { sb, admin } = await base('narrador');
    const { error } = await sb.rpc('banir_conta', { p_perfil: id, p_motivo: motivo || null, p_bloquear_email: !!bloquearEmail });
    if (error) return { erro: falta(error.message) };
    await travarLogin(admin, id, '876000h');
    return ok('Conta banida.');
  } catch (e) { return { erro: e.message }; }
}

export async function reativarConta(id) {
  try {
    const { sb, admin } = await base();
    const { error } = await sb.rpc('reativar_conta', { p_perfil: id });
    if (error) return { erro: falta(error.message) };
    await travarLogin(admin, id, 'none');
    return ok('Conta reativada.');
  } catch (e) { return { erro: e.message }; }
}

export async function mudarSeguranca(campos) {
  try {
    const { sb } = await base('narrador');
    const limpo = {};
    if (typeof campos.aprovar_novos === 'boolean') limpo.aprovar_novos = campos.aprovar_novos;
    if (typeof campos.cadastro_aberto === 'boolean') limpo.cadastro_aberto = campos.cadastro_aberto;
    if (['normal', 'escrita_trancada', 'so_equipe'].includes(campos.modo)) limpo.modo = campos.modo;
    const { error } = await sb.rpc('mudar_seguranca', { p: limpo });
    if (error) return { erro: falta(error.message) };
    revalidatePath('/', 'layout');
    return { ok: 'Salvo.' };
  } catch (e) { return { erro: e.message }; }
}

export async function criarConvite(usos, dias, nota) {
  try {
    const { sb } = await base();
    const { data, error } = await sb.rpc('criar_convite', { p_usos: Number(usos) || null, p_dias: Number(dias) || 0, p_nota: nota || null });
    if (error) return { erro: falta(error.message) };
    revalidatePath('/equipe/seguranca');
    return { ok: data };
  } catch (e) { return { erro: e.message }; }
}

export async function desativarConvite(codigo) {
  try { const { sb } = await base(); const { error } = await sb.rpc('desativar_convite', { p_codigo: codigo }); if (error) return { erro: falta(error.message) }; revalidatePath('/equipe/seguranca'); return { ok: true }; }
  catch (e) { return { erro: e.message }; }
}

export async function bloquearEmail(padrao, motivo, bloquear) {
  try { const { sb } = await base('narrador'); const { error } = await sb.rpc('bloquear_email', { p_padrao: padrao, p_motivo: motivo || null, p_bloquear: !!bloquear }); if (error) return { erro: falta(error.message) }; revalidatePath('/equipe/seguranca'); return { ok: true }; }
  catch (e) { return { erro: e.message }; }
}

// Qualquer membro: sai de todos os aparelhos (se achar que alguém pegou a conta)
export async function sairDeTodos() {
  const sb = await clienteServidor();
  if (sb) await sb.auth.signOut({ scope: 'global' });
  redirect('/entrar?aviso=saiu-de-todos');
}

// Apagar a própria conta: some o perfil, o e-mail e as conversas privadas; o que a pessoa escreveu
// nas sessões e no Chat fica, sem o nome (para não quebrar a história). O Narrador não pode.
export async function apagarMinhaConta(_, form) {
  try {
    const v = await getViewer();
    if (!v) return { erro: 'Entre na sua conta.' };
    if (v.perfil.cargo === 'narrador') return { erro: 'A conta do Narrador não pode ser apagada pelo site.' };
    if (String(form.get('confirma') || '').trim().toUpperCase() !== 'APAGAR') return { erro: 'Digite APAGAR para confirmar.' };
    const admin = clienteAdmin();
    if (!admin) return { erro: 'Falta a chave secreta do Supabase no Vercel.' };
    await admin.from('registro_equipe').insert({ quem: null, tabela: 'contas', op: 'APAGOU_A_PROPRIA', alvo: v.id, dono: null, mudou: { nome: [v.perfil.nome, null] } });
    const sb = await clienteServidor();
    await sb.auth.signOut({ scope: 'global' });
    const { error } = await admin.auth.admin.deleteUser(v.id);
    if (error) return { erro: error.message };
  } catch (e) { return { erro: e.message }; }
  redirect('/entrar?aviso=conta-apagada');
}
