import 'server-only';
import { createHash, randomBytes, randomUUID } from 'crypto';

// Conta sem e-mail: o sistema de login exige um endereço, então guardamos um que não existe
// (o domínio .invalid é reservado e nunca recebe mensagens).
export const DOMINIO_SEM_EMAIL = 'sem-email.invalid';
export const emailInterno = () => `${randomUUID()}@${DOMINIO_SEM_EMAIL}`;
export const semEmail = (e) => !e || String(e).toLowerCase().endsWith('@' + DOMINIO_SEM_EMAIL);

// Códigos D.K Guard: 10 letras/números fáceis de ler (sem 0, O, 1, I, L), no formato XXXXX-XXXXX
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function novoCodigo() {
  const b = randomBytes(10);
  const s = [...b].map((x) => LETRAS[x % LETRAS.length]).join('');
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}
export const limparCodigo = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const hashCodigo = (c) => createHash('sha256').update('dk-guard:' + limparCodigo(c)).digest('hex');

// Gera códigos pessoais novos (os antes não usados deixam de valer). Devolve os códigos em texto, para mostrar uma vez.
export async function gerarCodigosPessoais(admin, perfil, n = 8) {
  const codigos = Array.from({ length: n }, novoCodigo);
  await admin.from('dk_guard').delete().eq('perfil', perfil).eq('tipo', 'pessoal').is('usado_em', null);
  const { error } = await admin.from('dk_guard').insert(codigos.map((c) => ({ perfil, hash: hashCodigo(c), tipo: 'pessoal', criado_por: perfil })));
  if (error) throw new Error(/dk_guard/.test(error.message) ? 'Falta rodar o dk-guard.sql no Supabase.' : error.message);
  return codigos;
}

// Acha a conta pelo nome (sem diferenciar maiúsculas) ou pelo e-mail
export async function contaPor(admin, identificador) {
  const x = String(identificador || '').trim();
  if (!x) return null;
  if (x.includes('@')) {
    const { data } = await admin.rpc('perfil_do_email', { p_email: x }).then((r) => r, () => ({ data: null }));
    return data ? { id: data } : null;
  }
  if (x.length < 2 || x.length > 40) return null;
  const { data: p } = await admin.from('perfis').select('id, nome').ilike('nome', x.replace(/[%_\\]/g, '\\$&')).limit(2);
  return p?.length === 1 ? p[0] : null;
}

// Anti-robô feito pelo próprio site (para o cadastro sem e-mail, que não passa pelo Supabase)
export async function conferirRobo(token) {
  const chave = process.env.TURNSTILE_SECRET_KEY;
  if (!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || !chave) return true;
  if (!token) return false;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: new URLSearchParams({ secret: chave, response: String(token) }) });
    return !!(await r.json()).success;
  } catch { return false; }
}
