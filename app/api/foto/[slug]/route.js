import { wikiDoViewer } from '../../../../lib/publico';
import { fotoDaPagina } from '../../../../lib/wiki';

// Imagem da Infobox da wiki (usada como foto na ficha do protagonista).
export async function GET(_, { params }) {
  const { slug } = await params;
  const { w } = await wikiDoViewer();
  const page = w.bySlug[slug];
  const foto = page ? await fotoDaPagina(page) : null;
  if (!foto) return new Response('Sem foto', { status: 404 });
  return new Response(foto.dados, { headers: {
    'content-type': foto.tipo,
    'cache-control': page.estado === 'publicada' ? 'public, max-age=3600' : 'private, max-age=600'
  } });
}
