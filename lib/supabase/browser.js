'use client';
import { createBrowserClient } from '@supabase/ssr';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, supabaseLigado } from './env';

let c = null;
export function clienteNavegador() {
  if (!supabaseLigado) return null;
  if (!c) c = createBrowserClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  return c;
}
