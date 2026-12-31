// Renova a sessão de login a cada visita (padrão do Supabase para Next.js).
import { NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, supabaseLigado } from './lib/supabase/env';

export async function proxy(request) {
  // Formulários (server actions) mandados de outro site: recusa com 403 em vez de deixar virar erro 500
  if (request.method === 'POST' && request.headers.get('next-action')) {
    const origem = request.headers.get('origin');
    const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
    let outra = false;
    try { outra = !!origem && new URL(origem).host !== host; } catch { outra = true; }
    if (outra) return new NextResponse('Origem não permitida.', { status: 403, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }
  let response = NextResponse.next({ request });
  if (!supabaseLigado) return response;
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      }
    }
  });
  const { data } = await supabase.auth.getClaims();
  if (data?.claims?.sub || livre(request.nextUrl.pathname)) return response;
  // Sem login: páginas mandam para "Entrar" (voltando depois para onde a pessoa ia); a API responde 401.
  if (request.nextUrl.pathname.startsWith('/api/')) return NextResponse.json({ erro: 'Entre na sua conta.' }, { status: 401 });
  const url = request.nextUrl.clone();
  url.pathname = '/entrar';
  url.search = '';
  const destino = request.nextUrl.pathname + request.nextUrl.search;
  if (destino !== '/') url.searchParams.set('para', destino);
  url.searchParams.set('aviso', 'precisa-entrar');
  const r = NextResponse.redirect(url);
  response.cookies.getAll().forEach((c) => r.cookies.set(c));
  return r;
}

// O que dá para abrir sem estar logado: entrar, cadastro, senha, o guia do app e os arquivos técnicos.
const LIVRES = ['/entrar', '/cadastrar', '/privacidade', '/esqueci-senha', '/redefinir-senha', '/auth/', '/app',
  '/api/backup', '/api/drive/sincronizar', '/api/push/enviar', '/api/push/chave',
  '/manifest.webmanifest', '/sw.js', '/offline.html', '/.well-known/', '/robots.txt'];
function livre(caminho) {
  if (caminho === '/api/backup/baixar') return false;
  return LIVRES.some((l) => caminho === l || (l.endsWith('/') ? caminho.startsWith(l) : caminho.startsWith(l + '/')));
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico)$).*)']
};
