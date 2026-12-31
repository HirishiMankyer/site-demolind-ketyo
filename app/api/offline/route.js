import { NextResponse } from 'next/server';
import { clienteServidor } from '../../../lib/supabase/server';

// Tira a pessoa da lista de on-line na hora (ao fechar a aba).
export async function POST(req) {
  const sb = await clienteServidor();
  if (!sb) return NextResponse.json({ ok: false });
  const { data } = await sb.auth.getClaims();
  const id = data?.claims?.sub;
  if (id) {
    let disp = null;
    try { disp = (await req.json())?.dispositivo; } catch {}
    const antes = new Date(Date.now() - 11000).toISOString();
    // só este aparelho sai; se a pessoa continuar no outro, o sinal dele a traz de volta em segundos
    const col = disp === 'celular' ? { visto_cel: antes } : disp === 'computador' ? { visto_pc: antes } : {};
    let { error } = await sb.from('presenca').update({ visto_em: antes, ...col }).eq('id', id);
    if (error && Object.keys(col).length) await sb.from('presenca').update({ visto_em: antes }).eq('id', id);
  }
  return NextResponse.json({ ok: true });
}
