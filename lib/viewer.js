import 'server-only';
import { cache } from 'react';
import { connection } from 'next/server';
import { clienteServidor } from './supabase/server';

// Quem está vendo a página: null (visitante) ou { id, email, perfil }.
export const getViewer = cache(async () => {
  await connection(); // páginas dependem de quem está vendo: sempre renderizadas na hora
  const sb = await clienteServidor();
  if (!sb) return null;
  const { data } = await sb.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) return null;
  const { data: perfil } = await sb.from('perfis').select('*').eq('id', id).maybeSingle();
  if (!perfil) return null;
  return { id, email: data.claims.email, perfil };
});

export const ehEquipe = (v) => v && ['narrador', 'editor'].includes(v.perfil.cargo);
export const ehNarrador = (v) => v && v.perfil.cargo === 'narrador';

export const CARGOS = { narrador: 'Narrador', editor: 'Editor', jogador: 'Jogador', leitor: 'Leitor' };

export function tempoDesde(data) {
  if (!data) return '';
  const d = new Date(data + 'T12:00:00');
  const hoje = new Date();
  let meses = (hoje.getFullYear() - d.getFullYear()) * 12 + (hoje.getMonth() - d.getMonth());
  if (hoje.getDate() < d.getDate()) meses -= 1;
  if (meses < 1) {
    const dias = Math.max(0, Math.floor((hoje - d) / 86400000));
    return dias <= 1 ? 'desde hoje' : `há ${dias} dias`;
  }
  const anos = Math.floor(meses / 12); const m = meses % 12;
  const pa = anos ? `${anos} ${anos === 1 ? 'ano' : 'anos'}` : '';
  const pm = m ? `${m} ${m === 1 ? 'mês' : 'meses'}` : '';
  return 'há ' + [pa, pm].filter(Boolean).join(' e ');
}
