import { clienteServidor } from '../../../../../../lib/supabase/server';
import { lerCapituloFiel } from '../../../../../../lib/biblioteca';

// Imagens dos .docx dos capítulos (capa, ilustrações). Cada versão tem o seu endereço (?v=).
export async function GET(request, { params }) {
  const { id, rid } = await params;
  const sb = await clienteServidor();
  if (!sb || !/^\d+$/.test(id)) return new Response('Não encontrado', { status: 404 });
  const { data: cap } = await sb.from('capitulos').select('id, estado, versao_atual').eq('id', id).maybeSingle();
  if (!cap || cap.estado !== 'encerrado') return new Response('Não encontrado', { status: 404 });
  const n = Number(new URL(request.url).searchParams.get('v')) || cap.versao_atual;
  const { data: v } = await sb.from('capitulo_versoes').select('arquivo').eq('capitulo', cap.id).eq('numero', n).maybeSingle();
  if (!v) return new Response('Não encontrado', { status: 404 });
  const d = await lerCapituloFiel(v.arquivo);
  const m = d.midia[rid];
  if (!m) return new Response('Não encontrado', { status: 404 });
  return new Response(m.dados, { headers: { 'content-type': m.tipo, 'cache-control': 'public, max-age=31536000, immutable' } });
}
