// Endereço e chaves do Supabase. O endereço e a chave publicável podem ir para o navegador;
// a chave secreta fica só no servidor (variável SUPABASE_SECRET_KEY no Vercel).
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://cwdvupjefnidvxqpsvsi.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
export const supabaseLigado = Boolean(SUPABASE_PUBLISHABLE_KEY);
