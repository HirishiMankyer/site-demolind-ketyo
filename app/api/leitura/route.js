import { NextResponse } from 'next/server';
import { clienteServidor } from '../../../lib/supabase/server';

export async function POST(request) {
  const sb = await clienteServidor();
  if (!sb) return NextResponse.json({ ok: false });
  let b;
  try { b = await request.json(); } catch { return NextResponse.json({ ok: false }, { status: 400 }); }
  const secoes = Array.isArray(b.secoes) ? b.secoes.filter((x) => typeof x === 'string' && x.length <= 120).slice(0, 500) : [];
  const base = { p_slug: String(b.slug || '').slice(0, 120), p_versao: Number(b.versao) || 1, p_secoes: secoes,
    p_total: Number(b.total) || 1, p_ultima: typeof b.ultima === 'string' ? b.ultima.slice(0, 120) : null, p_segundos: Number(b.segundos) || 0 };
  let { error } = await sb.rpc('registrar_progresso', { ...base, p_progresso: Math.round(Number(b.progresso) || 0) });
  if (error && /registrar_progresso/.test(error.message)) ({ error } = await sb.rpc('registrar_leitura', base)); // SQL do ajuste ainda não rodado
  if (error) console.error('leitura:', error.message);
  return NextResponse.json({ ok: !error });
}
