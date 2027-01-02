import { NextResponse } from 'next/server';
import { clienteServidor } from '../../../lib/supabase/server';

// Progresso de leitura de um capítulo da Biblioteca (0 a 100) e tempo lido
export async function POST(request) {
  const sb = await clienteServidor();
  if (!sb) return NextResponse.json({ ok: false });
  let b;
  try { b = await request.json(); } catch { return NextResponse.json({ ok: false }, { status: 400 }); }
  const cap = Number(b.capitulo);
  if (!Number.isSafeInteger(cap) || cap <= 0) return NextResponse.json({ ok: false }, { status: 400 });
  const { error } = await sb.rpc('registrar_leitura_capitulo', { p_capitulo: cap, p_versao: Number(b.versao) || 1, p_progresso: Math.round(Number(b.progresso) || 0), p_segundos: Math.round(Number(b.segundos) || 0) });
  if (error && !/registrar_leitura_capitulo/.test(error.message)) console.error('leitura de capítulo:', error.message);
  return NextResponse.json({ ok: !error });
}
