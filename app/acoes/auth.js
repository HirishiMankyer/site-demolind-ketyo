'use server';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { clienteServidor } from '../../lib/supabase/server';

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

export async function entrar(_, form) {
  const sb = await clienteServidor();
  if (!sb) return { erro: 'O login ainda não foi configurado no site.' };
  const { data, error } = await sb.auth.signInWithPassword({ email: String(form.get('email')).trim(), password: String(form.get('senha')), options: robo(form) });
  if (error) return { erro: erroRobo(error.message) || erroPt(error.message) };
  if (!data.session) return { erro: 'O Supabase não devolveu a sessão. Confira se "Confirm email" está desligado.' };
  const para = String(form.get('para') || '/');
  redirect(para.startsWith('/') && !para.startsWith('//') ? para : '/');
}

export async function cadastrar(_, form) {
  const sb = await clienteServidor();
  if (!sb) return { erro: 'O cadastro ainda não foi configurado no site.' };
  const nome = String(form.get('nome') || '').trim();
  const senha = String(form.get('senha') || '');
  if (nome.length < 2 || nome.length > 40) return { erro: 'O nome precisa ter entre 2 e 40 caracteres.' };
  if (senha.length < 8) return { erro: 'A senha precisa ter pelo menos 8 caracteres.' };
  if (senha !== String(form.get('senha2') || '')) return { erro: 'As senhas não são iguais.' };
  const email = String(form.get('email')).trim();
  const convite = String(form.get('convite') || '').trim().toUpperCase().slice(0, 20);
  // e-mail bloqueado, cadastros fechados ou convite que não vale (sem o seguranca.sql, passa direto)
  const { data: barrado } = await sb.rpc('pode_cadastrar', { p_email: email, p_convite: convite || null });
  if (barrado) return { erro: barrado };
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
    await sb.auth.signOut({ scope: 'local' }); // sai só deste aparelho; os outros continuam logados
  }
  redirect('/');
}

export async function esqueciSenha(_, form) {
  const sb = await clienteServidor();
  if (!sb) return { erro: 'O login ainda não foi configurado no site.' };
  const { error } = await sb.auth.resetPasswordForEmail(String(form.get('email')).trim(), {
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
  const { error } = await sb.auth.updateUser({ password: senha });
  if (error) return { erro: error.message.includes('session') ? 'O link expirou. Peça um novo em "Esqueci a senha".' : erroPt(error.message) };
  return { ok: 'Senha alterada.' };
}
