import { notFound, redirect } from 'next/navigation';
import { baseForum } from '../../../lib/forumServidor';
import { wikiDoViewer } from '../../../lib/publico';
import { termosDaWiki } from '../../../lib/sessoes';
import ForumTopico from '../../../components/forum/ForumTopico';
import DefinirLocal from '../../../components/DefinirLocal';

export async function generateMetadata({ params }) {
  const { id } = await params;
  const b = await baseForum();
  const { data } = await b.sb.from('forum_topicos').select('titulo').eq('id', Number(id) || 0).maybeSingle();
  return { title: `${data?.titulo || 'Tópico'} · Fórum` };
}

export default async function Topico({ params }) {
  const { id } = await params;
  const [b, { w }] = await Promise.all([baseForum(), wikiDoViewer()]);
  if (!b.v) redirect(`/entrar?para=/forum/${id}`);
  if (b.falta) redirect('/forum');
  const { data: t } = await b.sb.from('forum_topicos').select('*').eq('id', Number(id) || 0).maybeSingle();
  if (!t) notFound();
  const { termos } = termosDaWiki(w);
  return (
    <>
      <DefinirLocal texto={`no Fórum · ${t.titulo.slice(0, 40)}`} />
      <ForumTopico inicial={t} secoes={b.secoes} eu={b.v.id} narrador={b.narrador} moderador={b.moderador} aceitou={b.aceitou} membros={b.membros} termos={termos} />
    </>
  );
}
