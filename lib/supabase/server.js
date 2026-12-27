import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { createClient as createPlainClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, supabaseLigado } from './env';

// Cliente com a sessão de quem está usando o site (respeita as regras de acesso).
export async function clienteServidor() {
  if (!supabaseLigado) return null;
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try { list.forEach(({ name, value, options }) => store.set(name, value, options)); } catch (e) { if (!String(e?.message).includes('Server Component')) console.error('cookies: não consegui gravar', e?.message); }
      }
    }
  });
}

// Cliente do servidor com a chave secreta: só para ler as wikis (inclusive ocultas) e montar o cache.
const SECRET = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
export const adminLigado = Boolean(SECRET);
let admin = null;
export function clienteAdmin() {
  if (!SECRET) return null;
  if (!admin) admin = createPlainClient(SUPABASE_URL, SECRET, { auth: { persistSession: false, autoRefreshToken: false } });
  return admin;
}
