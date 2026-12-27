import { NextResponse } from 'next/server';
import { wikiDoViewer } from '../../../../lib/publico';

// Página da wiki para o painel lateral da sessão (respeita wikis ocultas).
export async function GET(_, { params }) {
  const { slug } = await params;
  const { w } = await wikiDoViewer();
  const p = w.bySlug[slug];
  if (!p) return NextResponse.json({ erro: 'Página não encontrada.' }, { status: 404 });
  return NextResponse.json({ slug: p.slug, name: p.name, title: p.title, estado: p.estado, blocks: p.linked }, { headers: { 'cache-control': 'private, max-age=60' } });
}
