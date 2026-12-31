'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { clienteServidor, clienteAdmin } from '../../lib/supabase/server';
import { getViewer, ehEquipe, ehNarrador } from '../../lib/viewer';
import { emailInterno, semEmail, gerarCodigosPessoais, novoCodigo, hashCodigo } from '../../lib/guard';
import { alertarSeguranca } from '../../lib/alertas';
import { registrarEvento } from '../../lib/eventosConta';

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
  const v = await getViewer();
  if (v) await alertarSeguranca(v.id, '🛡 Sua conta saiu de todos os aparelhos', 'Todos os aparelhos foram desconectados e é preciso entrar de novo em cada um.');
  if (sb && v) await registrarEvento(sb, 'saiu_todos');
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

// ---------- E-mail opcional e D.K Guard ----------
async function conferirSenha(v, senha) {
  const admin = clienteAdmin();
  if (!admin) throw new Error('Falta a chave secreta do Supabase no Vercel.');
  const { data } = await admin.auth.admin.getUserById(v.id);
  const sb = await clienteServidor();
  const { error } = await sb.auth.signInWithPassword({ email: data?.user?.email, password: String(senha || '') });
  if (error) throw new Error('Senha atual incorreta.');
  return { admin, sb, email: data.user.email };
}

// Gera códigos D.K Guard novos para a própria conta (os antigos não usados deixam de valer)
export async function gerarMeusCodigos(_, form) {
  try {
    const v = await getViewer(); if (!v) return { erro: 'Entre na sua conta.' };
    const { admin } = await conferirSenha(v, form.get('senha'));
    const codigos = await gerarCodigosPessoais(admin, v.id);
    await alertarSeguranca(v.id, '🛡 Códigos D.K Guard novos foram gerados', 'Os códigos antigos que não tinham sido usados deixaram de valer.');
    revalidatePath('/conta');
    return { ok: 'Códigos novos gerados. Os antigos que você não usou não valem mais.', codigos };
  } catch (e) { return { erro: e.message }; }
}

// Tirar o e-mail da conta: passa a entrar só com o nome e a senha (e ganha códigos D.K Guard)
export async function tirarMeuEmail(_, form) {
  try {
    const v = await getViewer(); if (!v) return { erro: 'Entre na sua conta.' };
    if (v.perfil.cargo === 'narrador') return { erro: 'A conta do Narrador precisa do e-mail: é por ele que você recupera o acesso se algo der errado.' };
    const { admin, email } = await conferirSenha(v, form.get('senha'));
    if (semEmail(email)) return { erro: 'Sua conta já não tem e-mail.' };
    const codigos = await gerarCodigosPessoais(admin, v.id);
    const { error } = await admin.auth.admin.updateUserById(v.id, { email: emailInterno(), email_confirm: true });
    if (error) return { erro: error.message };
    await alertarSeguranca(v.id, '🛡 O e-mail foi tirado da sua conta', 'Agora a conta entra só com o nome e a senha, e a recuperação é pelos códigos D.K Guard.');
    revalidatePath('/conta');
    return { ok: 'Pronto: seu e-mail foi apagado da conta. Agora você entra com o nome e a senha.', codigos };
  } catch (e) { return { erro: e.message }; }
}

// Pôr (ou trocar) um e-mail numa conta, para poder recuperar a senha por ele
export async function adicionarEmail(_, form) {
  try {
    const v = await getViewer(); if (!v) return { erro: 'Entre na sua conta.' };
    const novo = String(form.get('email') || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(novo)) return { erro: 'Escreva um e-mail válido.' };
    const { admin, sb } = await conferirSenha(v, form.get('senha'));
    const { data: barrado } = await sb.rpc('pode_cadastrar', { p_email: novo, p_convite: null });
    if (barrado && /e-mail/i.test(barrado)) return { erro: barrado };
    const { error } = await admin.auth.admin.updateUserById(v.id, { email: novo, email_confirm: true });
    if (error) return { erro: /already|registered|exists/i.test(error.message) ? 'Esse e-mail já está em outra conta.' : error.message };
    await alertarSeguranca(v.id, '🛡 Um e-mail foi posto na sua conta', 'A partir de agora, o link de "Esqueci a senha" vai para o e-mail novo.');
    revalidatePath('/conta');
    return { ok: 'E-mail salvo. Confira se está certo: é para ele que vai o link de "Esqueci a senha".' };
  } catch (e) { return { erro: e.message }; }
}

// Narrador: gera um código D.K Guard para um membro (vale 24 horas, uma vez)
export async function gerarGuardMembro(id) {
  try {
    const { v, admin } = await base('narrador');
    if (!admin) return { erro: 'Falta a chave secreta do Supabase no Vercel.' };
    if (id === v.id) return { erro: 'Para a sua conta, use "Esqueci a senha" com o seu e-mail.' };
    const codigo = novoCodigo();
    const { error } = await admin.from('dk_guard').insert({ perfil: id, hash: hashCodigo(codigo), tipo: 'narrador', expira_em: new Date(Date.now() + 24 * 3600e3).toISOString(), criado_por: v.id });
    if (error) return { erro: /dk_guard/.test(error.message) ? 'Falta rodar o dk-guard.sql no Supabase.' : error.message };
    await admin.from('guard_tentativas').delete().eq('perfil', id);
    await admin.from('registro_equipe').insert({ quem: v.id, tabela: 'dk_guard', op: 'GERAR', alvo: id, dono: id, mudou: {} });
    await alertarSeguranca(id, '🛡 O Narrador gerou um código D.K Guard para a sua conta', 'O código vale por 24 horas e serve para criar uma senha nova.');
    return { ok: codigo };
  } catch (e) { return { erro: e.message }; }
}
