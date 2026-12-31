import { clienteServidor } from '../../../../lib/supabase/server';

// Foto de perfil: só para quem está logado (a pasta "fotos" é privada)
export async function GET(_, { params }) {
  const { caminho } = await params;
  const nome = (caminho || []).join('/');
  if (!/^[0-9a-f-]{36}\/[\w.-]+\.(jpg|jpeg|png|webp|gif)$/i.test(nome)) return new Response('Foto inválida', { status: 400 });
  const sb = await clienteServidor();
  if (!sb) return new Response('Sem banco', { status: 503 });
  const { data, error } = await sb.storage.from('fotos').download(nome);
  if (error || !data) return new Response('Foto não encontrada', { status: 404 });
  return new Response(data, { headers: { 'content-type': data.type || 'image/jpeg', 'cache-control': 'private, max-age=604800, immutable' } });
}
