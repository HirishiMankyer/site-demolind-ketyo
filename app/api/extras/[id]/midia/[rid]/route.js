import { clienteServidor } from '../../../../../../lib/supabase/server';
import { midiaDeExtra } from '../../../../../../lib/biblioteca';

// Imagens dos .docx de Extras (SBS e Especiais). Só para quem pode ler a publicação.
export async function GET(_, { params }) {
  const { id, rid } = await params;
  const sb = await clienteServidor();
  if (!sb || !/^\d+$/.test(id)) return new Response('Não encontrado', { status: 404 });
  const { data: p } = await sb.from('publicacoes').select('arquivo, apagada').eq('id', Number(id)).maybeSingle();
  if (!p?.arquivo || p.apagada) return new Response('Não encontrado', { status: 404 });
  try {
    const m = (await midiaDeExtra(p.arquivo))[rid];
    if (!m) return new Response('Não encontrado', { status: 404 });
    return new Response(m.dados, { headers: { 'content-type': m.tipo, 'cache-control': 'private, max-age=86400' } });
  } catch { return new Response('Não encontrado', { status: 404 }); }
}
