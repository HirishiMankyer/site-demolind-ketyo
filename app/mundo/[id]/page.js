import { notFound } from 'next/navigation';
import VerLocal from '../VerLocal';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Mundo' };
export default async function LocalDoMundo({ params }) {
  const { id } = await params;
  if (!/^\d{1,12}$/.test(id)) notFound();
  return <VerLocal id={Number(id)} />;
}
