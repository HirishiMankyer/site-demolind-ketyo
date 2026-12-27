import { NextResponse } from 'next/server';
import { clienteAdmin } from '../../../../lib/supabase/server';
import { enviarPendentes } from '../../../../lib/push';

// Chamado pelo agendador do Supabase a cada minuto quando há aviso pendente.
export async function POST(request) {
  const sb = clienteAdmin();
  if (!sb) return NextResponse.json({ ok: false }, { status: 503 });
  const { data } = await sb.from('config_interna').select('valor').eq('chave', 'cron_token').maybeSingle();
  const token = request.headers.get('x-dk-token');
  if (!data?.valor || token !== data.valor) return NextResponse.json({ ok: false }, { status: 401 });
  const r = await enviarPendentes();
  return NextResponse.json({ ok: true, ...r });
}
