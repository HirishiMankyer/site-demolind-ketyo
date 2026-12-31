import { NextResponse } from 'next/server';
import { clienteServidor } from '../../../lib/supabase/server';

// Tira a pessoa da lista de on-line na hora (ao fechar a aba).
// Só aceita chamadas do próprio site, com a conta aberta e com o corpo no formato certo.
const APARELHOS = ['celular', 'computador'];
const resposta = (status, corpo) => NextResponse.json(corpo, { status, headers: { 'cache-control': 'no-store' } });

export async function POST(req) {
  // mesmo site (o navegador sempre manda Origin num POST)
  const origem = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  try { if (!origem || new URL(origem).host !== host) return resposta(403, { erro: 'Origem não permitida.' }); } catch { return resposta(403, { erro: 'Origem não permitida.' }); }
  if (Number(req.headers.get('content-length') || 0) > 512) return resposta(413, { erro: 'Corpo grande demais.' });

  const sb = await clienteServidor();
  if (!sb) return resposta(503, { erro: 'Indisponível.' });
  const { data } = await sb.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) return resposta(401, { erro: 'Entre na sua conta.' });

  // corpo: vazio ou { "dispositivo": "celular" | "computador" }
  let disp = null;
  const texto = (await req.text()).slice(0, 512);
  if (texto.trim()) {
    let corpo;
    try { corpo = JSON.parse(texto); } catch { return resposta(400, { erro: 'JSON inválido.' }); }
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return resposta(400, { erro: 'Formato inválido.' });
    if (corpo.dispositivo != null && !APARELHOS.includes(corpo.dispositivo)) return resposta(400, { erro: 'Aparelho inválido.' });
    disp = corpo.dispositivo || null;
  }

  const antes = new Date(Date.now() - 11000).toISOString();
  // só este aparelho sai; se a pessoa continuar no outro, o sinal dele a traz de volta em segundos
  const col = disp === 'celular' ? { visto_cel: antes } : disp === 'computador' ? { visto_pc: antes } : {};
  const { error } = await sb.from('presenca').update({ visto_em: antes, ...col }).eq('id', id);
  if (error && Object.keys(col).length) await sb.from('presenca').update({ visto_em: antes }).eq('id', id);
  return resposta(200, { ok: true });
}
