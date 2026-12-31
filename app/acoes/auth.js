'use server';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { clienteServidor, clienteAdmin } from '../../lib/supabase/server';
import { emailInterno, semEmail, gerarCodigosPessoais, contaPor, conferirRobo, hashCodigo, limparCodigo } from '../../lib/guard';
import { alertarSeguranca } from '../../lib/alertas';
import { registrarEvento } from '../../lib/eventosConta';
import { destinoSeguro } from '../../lib/destino';
import { tirarFatores } from '../../lib/doisFatores';

const erroPt = (msg = '') => {
  const m = msg.toLowerCase();
  if (m.includes('invalid login')) return 'E-mail ou senha incorretos.';
  if (m.includes('email not confirmed')) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
  if (m.includes('already registered') || m.includes('already been registered')) return 'Já existe uma conta com este e-mail.';
  if (m.includes('password should be') || m.includes('weak')) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (m.includes('rate limit') || m.includes('security purposes')) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
  if (m.includes('invalid') && m.includes('email')) return 'Este e-mail não parece válido.';
  return 'Não deu certo: ' + msg;
};

const robo = (form) => { const t = form.get('cf-turnstile-response'); return t ? { captchaToken: String(t) } : {}; };
const erroRobo = (m) => (/captcha/i.test(m || '') ? 'Confirme que você não é um robô (a caixinha acima do botão) e tente de novo.' : null);

async function origem() {
  const h = await headers();
  return `${h.get('x-forwarded-proto') || 'https'}://${h.get('x-forwarded-host') || h.get('host')}`;
}

// Aceita o e-mail ou o nome da conta. O e-mail de um nome é buscado só aqui no servidor (nunca vai para o navegador).
async function emailDe(identificador) {
  const x = String(identificador || '').trim();
  if (x.includes('@')) return x;
  if (x.length < 2 || x.length > 40) return null;
  const admin = clienteAdmin();
  if (!admin) return null;
  const { data: p } = await admin.from('perfis').select('id').ilike('nome', x.replace(/[%_\\]/g, '\\$&')).limit(2);
  if (p?.length !== 1) return null;
  const { data } = await admin.auth.admin.getUserById(p[0].id);
  return data?.user?.email || null;
}

export async function entrar(_, form) {
  const sb = await clienteServidor();
  if (!sb) return { erro: 'O login ainda não foi configurado no site.' };
  const email = await emailDe(form.get('email'));
  if (!email) return { erro: 'Nome da conta, e-mail ou senha incorretos.' };
  const { data, error } = await sb.auth.signInWithPassword({ email, password: String(form.get('senha')), options: robo(form) });
  if (error) return { erro: erroRobo(error.message) || (/invalid login/i.test(error.message) ? 'Nome da conta, e-mail ou senha incorretos.' : erroPt(error.message)) };
  if (!data.session) return { erro: 'O Supabase não devolveu a sessão. Confira se "Confirm email" está desligado.' };
  await registrarEvento(sb, 'entrou');
  redirect(destinoSeguro(form.get('para')));
}

export async function cadastrar(_, form) {
  const sb = await clienteServidor();
  if (!sb) return { erro: 'O cadastro ainda não foi configurado no site.' };
  const nome = String(form.get('nome') || '').trim();
  const senha = String(form.get('senha') || '');
  if (nome.length < 2 || nome.length > 40) return { erro: 'O nome precisa ter entre 2 e 40 caracteres.' };
  if (senha.length < 8) return { erro: 'A senha precisa ter pelo menos 8 caracteres.' };
  if (senha !== String(form.get('senha2') || '')) return { erro: 'As senhas não são iguais.' };
  const email = String(form.get('email') || '').trim();
  const convite = String(form.get('convite') || '').trim().toUpperCase().slice(0, 20);
  // e-mail bloqueado, cadastros fechados ou convite que não vale (sem o seguranca.sql, passa direto)
  const { data: barrado } = await sb.rpc('pode_cadastrar', { p_email: email || null, p_convite: convite || null });
  if (barrado) return { erro: barrado };
  const admin = clienteAdmin();
  // o nome também serve para entrar, então não pode repetir (nem com maiúsculas diferentes)
  if (admin && await contaPor(admin, nome)) return { erro: 'Esse nome já está em uso. Escolha outro.' };
  if (!email) {
    // Conta só com nome e senha: criada pelo servidor do site, com um endereço interno que não existe
    if (!admin) return { erro: 'Falta a chave secreta do Supabase no Vercel.' };
    if (!(await conferirRobo(form.get('cf-turnstile-response')))) return { erro: 'Confirme que você não é um robô (a caixinha acima do botão) e tente de novo.' };
    const interno = emailInterno();
    const { data: novo, error: e1 } = await admin.auth.admin.createUser({ email: interno, password: senha, email_confirm: true, user_metadata: { nome, sem_email: true, ...(convite ? { convite } : {}) } });
    if (e1) return { erro: /database error/i.test(e1.message) ? 'Não foi possível criar a conta com estes dados.' : erroPt(e1.message) };
    let codigos;
    try { codigos = await gerarCodigosPessoais(admin, novo.user.id); } catch (e) { return { erro: 'A conta foi criada, mas os códigos D.K Guard não: ' + e.message + ' Entre com o seu nome e gere os códigos em Conta.' }; }
    await sb.auth.signInWithPassword({ email: interno, password: senha });
    return { ok: `Conta "${nome}" criada! Você entra com o nome e a senha.`, codigos, esconder: true, depois: '/conta?novo=1' };
  }
  const { data, error } = await sb.auth.signUp({
    email, password: senha,
    options: { data: { nome, ...(convite ? { convite } : {}) }, emailRedirectTo: `${await origem()}/auth/callback?next=/conta`, ...robo(form) }
  });
  if (error) return { erro: erroRobo(error.message) || (/database error saving/i.test(error.message) ? 'Não foi possível criar a conta com estes dados.' : erroPt(error.message)) };
  if (data.session) redirect('/conta?novo=1');
  return { ok: 'Conta criada. Enviamos um link de confirmação para o seu e-mail; abra-o para entrar.' };
}

export async function sair() {
  const sb = await clienteServidor();
  if (sb) {
    // sai da lista de on-line na hora, sem esperar os 3 minutos
    const { data } = await sb.auth.getClaims();
    if (data?.claims?.sub) await sb.from('presenca').update({ visto_em: new Date(Date.now() - 190000).toISOString() }).eq('id', data.claims.sub);
    if (data?.claims?.sub) await registrarEvento(sb, 'saiu');
    await sb.auth.signOut({ scope: 'local' }); // sai só deste aparelho; os outros continuam logados
  }
  redirect('/');
}

export async function esqueciSenha(_, form) {
  const sb = await clienteServidor();
  if (!sb) return { erro: 'O login ainda não foi configurado no site.' };
  const email = await emailDe(form.get('email'));
  // conta sem e-mail: não há para onde mandar o link
  if (email && semEmail(email)) return { ok: 'Esta conta não tem e-mail. Use um código D.K Guard logo abaixo (os que você guardou ao se cadastrar, ou um que o Narrador gerar para você).' };
  // mesmo sem achar a conta, a resposta é a mesma (não revela quem tem conta)
  if (!email) return { ok: 'Se existir uma conta com esse nome ou e-mail, o link chega no e-mail dela em alguns minutos. Olhe também a caixa de spam.' };
  const { error } = await sb.auth.resetPasswordForEmail(email, {
    redirectTo: `${await origem()}/auth/callback?next=/redefinir-senha`, ...robo(form)
  });
  if (error) return { erro: erroRobo(error.message) || erroPt(error.message) };
  return { ok: 'Se houver uma conta com este e-mail, enviamos um link para criar uma senha nova. Abra-o neste mesmo navegador.' };
}

export async function redefinirSenha(_, form) {
  const sb = await clienteServidor();
  if (!sb) return { erro: 'O login ainda não foi configurado no site.' };
  const senha = String(form.get('senha') || '');
  if (senha.length < 8) return { erro: 'A senha precisa ter pelo menos 8 caracteres.' };
  if (senha !== String(form.get('senha2') || '')) return { erro: 'As senhas não são iguais.' };
  const { data: troca, error } = await sb.auth.updateUser({ password: senha });
  if (error) return { erro: error.message.includes('session') ? 'O link expirou. Peça um novo em "Esqueci a senha".' : erroPt(error.message) };
  await alertarSeguranca(troca?.user?.id, '🛡 A senha da sua conta foi trocada', 'A senha foi trocada pelo link de "Esqueci a senha".');
  return { ok: 'Senha alterada.' };
}

// Criar uma senha nova com um código D.K Guard (o pessoal, ou o que o Narrador gerou)
export async function usarGuard(_, form) {
  const admin = clienteAdmin();
  if (!admin) return { erro: 'Falta a chave secreta do Supabase no Vercel.' };
  const senha = String(form.get('senha') || '');
  if (senha.length < 8) return { erro: 'A senha nova precisa ter pelo menos 8 caracteres.' };
  if (senha !== String(form.get('senha2') || '')) return { erro: 'As senhas não são iguais.' };
  const errado = { erro: 'Nome da conta ou código D.K Guard incorretos.' };
  const conta = await contaPor(admin, form.get('conta'));
  if (!conta) return errado;
  // no máximo 5 tentativas erradas por hora em cada conta
  const desde = new Date(Date.now() - 3600e3).toISOString();
  const { count } = await admin.from('guard_tentativas').select('perfil', { count: 'exact', head: true }).eq('perfil', conta.id).gte('em', desde);
  if ((count || 0) >= 5) return { erro: 'Muitas tentativas erradas nesta conta. Espere 1 hora ou peça um código novo ao Narrador.' };
  if (limparCodigo(form.get('codigo')).length !== 10) { await admin.from('guard_tentativas').insert({ perfil: conta.id }); return errado; }
  const { data: cod } = await admin.from('dk_guard').select('id, tipo, expira_em').eq('perfil', conta.id).eq('hash', hashCodigo(form.get('codigo'))).is('usado_em', null).maybeSingle();
  if (!cod || (cod.expira_em && new Date(cod.expira_em) < new Date())) { await admin.from('guard_tentativas').insert({ perfil: conta.id }); return errado; }
  await admin.from('dk_guard').update({ usado_em: new Date().toISOString() }).eq('id', cod.id);
  const { data: u, error } = await admin.auth.admin.updateUserById(conta.id, { password: senha });
  if (error) return { erro: erroPt(error.message) };
  // perdeu o celular? o D.K Guard também desliga o 2FA (a pessoa ativa de novo depois)
  const semFatores = await tirarFatores(admin, conta.id).catch(() => 0);
  if (semFatores) await alertarSeguranca(conta.id, '🔓 A verificação em duas etapas foi desligada', 'O uso do código D.K Guard desligou o 2FA. Ative de novo na Conta.');
  await alertarSeguranca(conta.id, '🛡 Um código D.K Guard foi usado na sua conta', cod.tipo === 'narrador' ? 'O código que o Narrador gerou foi usado para criar uma senha nova.' : 'Um dos seus códigos pessoais foi usado para criar uma senha nova.');
  const sb = await clienteServidor();
  await sb.auth.signInWithPassword({ email: u.user.email, password: senha });
  redirect('/conta?aviso=senha-nova');
}
