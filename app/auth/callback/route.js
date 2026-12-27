import { NextResponse } from 'next/server';
import { clienteServidor } from '../../../lib/supabase/server';

// Link do e-mail (confirmação de cadastro ou nova senha).
export async function GET(request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const next = url.searchParams.get('next') || '/';
  const destino = next.startsWith('/') && !next.startsWith('//') ? next : '/';
  const sb = await clienteServidor();
  if (code && sb) {
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(destino, url.origin));
  }
  // O e-mail pode ter sido confirmado mesmo assim (link aberto em outro navegador).
  const aviso = destino === '/redefinir-senha' ? 'link-expirado' : 'confirmado';
  return NextResponse.redirect(new URL(`/entrar?aviso=${aviso}`, url.origin));
}
