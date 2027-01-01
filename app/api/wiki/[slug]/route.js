import { NextResponse } from 'next/server';
import { wikiDoViewer } from '../../../../lib/publico';

// Página da wiki para o painel lateral da sessão (respeita wikis ocultas).
export async function GET(_, { params }) {
  const { slug } = await params;
  const { w } = await wikiDoViewer();
  const p = w.bySlug[slug];
  if (!p) return NextResponse.json({ erro: 'Página não encontrada.' }, { status: 404 });
  // abas: a página principal guarda a barra; uma aba mostra a barra da principal (só as que a pessoa pode ver)
  const principal = p.abaDe ? w.bySlug[p.abaDe] || p : p;
  const abas = (principal.abas || []).filter((a) => w.bySlug[a.slug]).map((a) => ({ nome: a.nome, slug: a.slug }));
  const ficha = p.abaDe ? null : p.ficha || null;
  return NextResponse.json({ slug: p.slug, name: p.name, title: principal.title, estado: p.estado, blocks: p.linked, abas, ficha, temFoto: !!principal.temFoto, fotoSlug: principal.slug }, { headers: { 'cache-control': 'private, max-age=60' } });
}
