import 'server-only';
import { clienteServidor } from './supabase/server';

export const RPGS = ['RPG D.K.', 'RPG P.S.', 'Gaiden'];

export async function sessoes({ futuras = true, limite = 20 } = {}) {
  const sb = await clienteServidor();
  if (!sb) return [];
  let q = sb.from('agenda').select('*');
  const corte = new Date(Date.now() - 3 * 3600 * 1000).toISOString(); // fica em "próximas" até 3h depois do início
  q = futuras ? q.gte('inicio', corte).order('inicio') : q.lt('inicio', corte).order('inicio', { ascending: false });
  const { data, error } = await q.limit(limite);
  if (error) { console.error('agenda:', error.message); return []; }
  return data;
}

const TZ = 'America/Sao_Paulo';
export const diaCurto = (d) => new Date(d).toLocaleDateString('pt-BR', { timeZone: TZ, day: '2-digit', month: 'short' }).replace('.', '');
export const semana = (d) => new Date(d).toLocaleDateString('pt-BR', { timeZone: TZ, weekday: 'long' });
export const hora = (d) => new Date(d).toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
// valor para <input type="datetime-local"> no horário de Brasília
export const paraInput = (d) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(d)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};
