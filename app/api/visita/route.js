import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { clienteServidor } from '../../../lib/supabase/server';

// Uma visita por pessoa e página a cada 30 min. Visitantes sem conta ganham um identificador anônimo.
export async function POST(request) {
  const sb = await clienteServidor();
  if (!sb) return NextResponse.json({ ok: false });
  let b;
  try { b = await request.json(); } catch { return NextResponse.json({ ok: false }, { status: 400 }); }
  const store = await cookies();
  let v = store.get('dk-v')?.value;
  const novo = !v || !/^[a-z0-9-]{20,64}$/.test(v);
  if (novo) v = crypto.randomUUID();
  const { error } = await sb.rpc('registrar_visita', { p_slug: String(b.slug || '').slice(0, 120), p_visitante: v });
  if (error) console.error('visita:', error.message);
  const res = NextResponse.json({ ok: !error });
  if (novo) res.cookies.set('dk-v', v, { maxAge: 60 * 60 * 24 * 400, sameSite: 'lax', httpOnly: true, secure: true, path: '/' });
  return res;
}
