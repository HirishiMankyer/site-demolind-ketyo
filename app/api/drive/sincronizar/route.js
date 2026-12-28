import { NextResponse } from 'next/server';
import { clienteAdmin } from '../../../../lib/supabase/server';
import { sincronizarDrive } from '../../../../lib/drive';

export const maxDuration = 60;

// Chamado pelo agendador do Supabase a cada 10 minutos.
export async function POST(request) {
  const sb = clienteAdmin();
  if (!sb) return NextResponse.json({ ok: false }, { status: 503 });
  const { data } = await sb.from('config_interna').select('valor').eq('chave', 'cron_token').maybeSingle();
  if (!data?.valor || request.headers.get('x-dk-token') !== data.valor) return NextResponse.json({ ok: false }, { status: 401 });
  try { return NextResponse.json({ ok: true, ...(await sincronizarDrive()) }); }
  catch (e) { console.error('drive:', e); return NextResponse.json({ ok: false, erro: e.message }, { status: 500 }); }
}
