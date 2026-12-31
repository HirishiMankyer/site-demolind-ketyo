import { redirect } from 'next/navigation';
import { baseForum } from '../../../lib/forumServidor';
import RegrasForum from '../../../components/forum/RegrasForum';

export const metadata = { title: 'Regras do Fórum' };

export default async function Regras({ searchParams }) {
  const sp = await searchParams;
  const b = await baseForum();
  if (!b.v) redirect('/entrar?para=/forum/regras');
  if (b.falta) redirect('/forum');
  return <div className="wrap" style={{ maxWidth: 760 }}><RegrasForum cfg={b.cfg} aceitou={b.aceitou} narrador={b.narrador} para={/^(\d+|novo)$/.test(sp?.para || '') ? sp.para : ''} /></div>;
}
