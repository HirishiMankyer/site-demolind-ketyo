import { NextResponse } from 'next/server';
import { clienteServidor } from '../../../lib/supabase/server';

// Tira a pessoa da lista de on-line na hora (ao fechar a aba).
export async function POST() {
  const sb = await clienteServidor();
  if (!sb) return NextResponse.json({ ok: false });
  const { data } = await sb.auth.getClaims();
  const id = data?.claims?.sub;
  if (id) await sb.from('presenca').update({ visto_em: new Date(Date.now() - 190000).toISOString() }).eq('id', id);
  return NextResponse.json({ ok: true });
}
