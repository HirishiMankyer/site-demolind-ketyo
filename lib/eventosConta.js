import 'server-only';
import { headers } from 'next/headers';
import { dispositivoDoUA } from './dispositivo';

// Entradas e saídas da conta (só o Narrador vê; sem o conexoes.sql, nada acontece)
export async function registrarEvento(sb, evento) {
  try { await sb.rpc('registrar_evento_conta', { p_evento: evento, p_dispositivo: dispositivoDoUA((await headers()).get('user-agent')) }); } catch {}
}
