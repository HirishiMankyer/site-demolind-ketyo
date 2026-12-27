import { NextResponse } from 'next/server';
import { chavesVapid } from '../../../../lib/push';

export async function GET() {
  const k = await chavesVapid();
  return NextResponse.json({ chave: k?.publica || null }, { headers: { 'cache-control': 'no-store' } });
}
