import 'server-only';
import { getViewer, ehEquipe, ehNarrador } from './viewer';
import { loadWiki } from './wiki';

// Wiki vista por quem está no site: a equipe vê ocultas e rascunhos.
export async function wikiDoViewer() {
  const v = await getViewer();
  const equipe = ehEquipe(v);
  return { v, equipe, narrador: ehNarrador(v), w: await loadWiki(equipe ? 'equipe' : 'publico') };
}
