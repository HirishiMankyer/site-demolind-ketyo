import { getViewer, ehNarrador } from '../../lib/viewer';
import { wikiDoViewer } from '../../lib/publico';
import { termosDaWiki, membrosMapa } from '../../lib/sessoes';
import Publicacoes from '../../components/Publicacoes';

export const metadata = { title: 'Notícias · Demolind Ketyo' };

export default async function Pagina({ searchParams }) {
  const { canal } = await searchParams;
  const [v, { w }, membros] = await Promise.all([getViewer(), wikiDoViewer(), membrosMapa()]);
  const { termos } = termosDaWiki(w);
  const equipe = ['narrador', 'editor'].includes(v?.cargo);
  return <Publicacoes aba="noticias" inicial={canal} eu={v?.id} equipe={equipe} narrador={ehNarrador(v)} membros={membros} termos={termos} />;
}
