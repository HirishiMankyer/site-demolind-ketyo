import { clienteServidor } from '../../../lib/supabase/server';

// Tudo o que o site guarda sobre quem está logado, num arquivo .json
export async function GET() {
  const sb = await clienteServidor();
  if (!sb) return new Response('Sem banco', { status: 503 });
  const { data, error } = await sb.rpc('meus_dados');
  if (error) return new Response(/meus_dados/.test(error.message) ? 'Falta rodar o privacidade.sql no Supabase.' : error.message, { status: 500 });
  if (data?.email && /@sem-email\.invalid$/i.test(data.email)) data.email = null; // conta sem e-mail
  const dia = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  return new Response(JSON.stringify(data, null, 2), { headers: {
    'content-type': 'application/json; charset=utf-8',
    'content-disposition': `attachment; filename="meus-dados-demolind-ketyo-${dia}.json"`,
    'cache-control': 'no-store'
  } });
}
