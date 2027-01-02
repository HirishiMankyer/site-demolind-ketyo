import { clienteServidor, clienteAdmin } from './supabase/server';

// Entrega uma imagem do Mundo só se a pessoa pode ver o registro (a política de leitura decide)
export async function entregarImagem(tabela, id) {
  const sb = await clienteServidor();
  if (!sb) return new Response('Sem acesso', { status: 401 });
  const { data: r } = await sb.from(tabela).select('imagem').eq('id', Number(id)).maybeSingle();
  if (!r?.imagem) return new Response('Sem imagem', { status: 404 });
  const admin = clienteAdmin();
  const { data, error } = admin ? await admin.storage.from('mundo').download(r.imagem) : { error: true };
  if (error || !data) return new Response('Sem imagem', { status: 404 });
  return new Response(data, { headers: { 'content-type': data.type || 'image/png', 'cache-control': 'private, max-age=3600' } });
}
