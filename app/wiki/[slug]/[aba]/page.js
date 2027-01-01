import { notFound, redirect } from 'next/navigation';
import { wikiDoViewer } from '../../../../lib/publico';
import { slugify } from '../../../../lib/slug';

// Endereço amigável de uma aba: /wiki/rentaro/poder → a página "Rentaro - Poder"
export default async function AbaDaWiki({ params }) {
  const { slug, aba } = await params;
  const { w } = await wikiDoViewer();
  const pai = w.bySlug[slug];
  const alvo = pai?.abas?.find((a) => slugify(a.nome) === slugify(decodeURIComponent(aba)));
  if (!alvo) notFound();
  redirect(`/wiki/${alvo.slug}`);
}
