import { NextResponse } from 'next/server';
import { clienteAdmin } from '../../../lib/supabase/server';
import { fazerBackup } from '../../../lib/backup';

export const maxDuration = 60;

// Chamado pelo agendador do Supabase todo dia às 4h.
export async function POST(request) {
  const sb = clienteAdmin();
  if (!sb) return NextResponse.json({ ok: false }, { status: 503 });
  const { data } = await sb.from('config_interna').select('valor').eq('chave', 'cron_token').maybeSingle();
  if (!data?.valor || request.headers.get('x-dk-token') !== data.valor) return NextResponse.json({ ok: false }, { status: 401 });
  try { const r = await fazerBackup(); return NextResponse.json({ ok: true, nome: r.nome, tamanho: r.tamanho }); }
  catch (e) { console.error('backup:', e); return NextResponse.json({ ok: false, erro: e.message }, { status: 500 }); }
}
