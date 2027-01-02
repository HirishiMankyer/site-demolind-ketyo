import { clienteServidor, clienteAdmin } from '../../../../../lib/supabase/server';

// Imagem de um lugar do Mundo: só para quem pode ver o lugar (rascunho só para a Equipe)
export async function GET(_, { params }) {
  const { id } = await params;
  const sb = await clienteServidor();
  if (!sb) return new Response('Sem acesso', { status: 401 });
  const { data: l } = await sb.from('mundo_locais').select('imagem, estado').eq('id', Number(id)).maybeSingle();
  if (!l?.imagem) return new Response('Sem imagem', { status: 404 });
  const admin = clienteAdmin();
  const { data, error } = admin ? await admin.storage.from('mundo').download(l.imagem) : { error: true };
  if (error || !data) return new Response('Sem imagem', { status: 404 });
  return new Response(data, { headers: { 'content-type': data.type || 'image/png', 'cache-control': 'private, max-age=3600' } });
}
