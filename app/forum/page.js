import { redirect } from 'next/navigation';
import { baseForum } from '../../lib/forumServidor';
import ForumLista from '../../components/forum/ForumLista';

export const metadata = { title: 'Fórum · Demolind Ketyo' };

export default async function Forum({ searchParams }) {
  const sp = await searchParams;
  const b = await baseForum();
  if (!b.v) redirect('/entrar?para=/forum');
  if (b.falta) return <div className="wrap"><div className="card"><p className="msg erro" style={{ margin: 0 }}>O Fórum ainda não foi ativado (falta rodar o <b>forum.sql</b> no Supabase).</p></div></div>;
  return <ForumLista secoes={b.secoes} eu={b.v.id} narrador={b.narrador} moderador={b.moderador} aceitou={b.aceitou} membros={b.membros} inicial={sp?.secao || ''} moderar={!!sp?.moderar} />;
}
