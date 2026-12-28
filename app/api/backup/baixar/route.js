import { NextResponse } from 'next/server';
import { getViewer, ehNarrador } from '../../../../lib/viewer';
import { linkBackup } from '../../../../lib/backup';

export async function GET(request) {
  const v = await getViewer();
  if (!ehNarrador(v)) return NextResponse.json({ erro: 'Só o Narrador.' }, { status: 403 });
  try { return NextResponse.redirect(await linkBackup(new URL(request.url).searchParams.get('nome') || '')); }
  catch (e) { return NextResponse.json({ erro: e.message }, { status: 400 }); }
}
