import Link from 'next/link';
import { notFound } from 'next/navigation';
import { clienteServidor } from '../../../../lib/supabase/server';
import { wikiDoViewer } from '../../../../lib/publico';
import { lerSbs } from '../../../../lib/biblioteca';
import LeitorCapituloCliente from '../../../../components/capitulo/LeitorCapituloCliente';

export const metadata = { title: 'Especiais · Extras' };

export default async function LerEspecial({ params }) {
  const { id } = await params;
  const sb = await clienteServidor();
  const { data: p } = await sb.from('publicacoes').select('*').eq('id', Number(id)).eq('canal', 'especiais').eq('apagada', false).maybeSingle();
  if (!p?.arquivo) notFound();
  const { w } = await wikiDoViewer();
  let secoes = null, erro = '';
  try { secoes = await lerSbs(p.arquivo, w.linker); } catch (e) { erro = e.message; }
  const linked = new Set();
  for (const s of secoes || []) for (const b of s.blocos) for (const r of b.runs || []) if (r.link) linked.add(r.link);
  const previews = Object.fromEntries([...linked].filter((s) => w.bySlug[s]).map((s) => [s, { name: w.bySlug[s].name, summary: w.bySlug[s].summary }]));
  return (
    <div className="wrap">
      <div className="small muted"><Link className="wl" href="/extras?canal=especiais">Extras › Especiais</Link></div>
      <h1 style={{ margin: '4px 0 2px' }}>🎬 {p.titulo}</h1>
      {erro ? <div className="msg erro">Não consegui abrir o .docx: {erro}</div>
        : <LeitorCapituloCliente key={`esp-${p.id}`} capId={null} versao={1} midiaBase={`/api/extras/${p.id}/midia`} chave={`esp-${p.id}`} secoes={secoes} previews={previews} />}
    </div>
  );
}
