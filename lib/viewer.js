import 'server-only';
import { cache } from 'react';
import { connection } from 'next/server';
import { clienteServidor, clienteAdmin } from './supabase/server';

// Quem está vendo a página: null (visitante) ou { id, email, perfil }.
export const getViewer = cache(async () => {
  await connection(); // páginas dependem de quem está vendo: sempre renderizadas na hora
  const sb = await clienteServidor();
  if (!sb) return null;
  const { data } = await sb.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) return null;
  // a própria linha inteira vem por uma função (as preferências dos outros não são legíveis); sem o privacidade.sql, lê direto
  let { data: linhas, error } = await sb.rpc('meu_perfil');
  let perfil = Array.isArray(linhas) ? linhas[0] || null : null;
  if (error) ({ data: perfil, error } = await sb.from('perfis').select('*').eq('id', id).maybeSingle());
  if (error) console.error('perfil: erro ao ler', error.message);
  if (!perfil) perfil = await criarPerfilQueFaltou(data.claims);
  if (!perfil) return null;
  // conta esperando aprovação, suspensa, banida, ou site só da equipe (sem o seguranca.sql, tudo liberado)
  const { data: sit } = await sb.rpc('minha_situacao');
  // verificação em duas etapas: ativa? e o código já foi digitado nesta sessão?
  let mfa = { ativo: false, precisaCodigo: false };
  try {
    const { data: n } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (n) mfa = { ativo: n.nextLevel === 'aal2', precisaCodigo: n.currentLevel === 'aal1' && n.nextLevel === 'aal2' };
  } catch {}
  return { id, email: data.claims.email, perfil, situacao: sit || { situacao: 'ativo', modo: 'normal' }, mfa };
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

// Conta criada antes do banco estar pronto: cria o perfil agora (mesma regra do cadastro).
async function criarPerfilQueFaltou(claims) {
  const admin = clienteAdmin();
  if (!admin) return null;
  const nomeBase = (claims.user_metadata?.nome || String(claims.email || '').split('@')[0] || 'Membro').trim().slice(0, 40);
  const nome = nomeBase.length < 2 ? nomeBase + '_' : nomeBase;
  const { count, error: e0 } = await admin.from('perfis').select('id', { count: 'exact', head: true }).eq('cargo', 'narrador');
  if (e0) { console.error('perfil: banco indisponível', e0.message); return null; }
  const { data, error } = await admin.from('perfis').upsert({ id: claims.sub, nome, cargo: count ? 'leitor' : 'narrador' }, { onConflict: 'id', ignoreDuplicates: true }).select('*').maybeSingle();
  if (error) { console.error('perfil: não consegui criar', error.message); return null; }
  await admin.from('presenca').upsert({ id: claims.sub }, { onConflict: 'id', ignoreDuplicates: true });
  return data || (await admin.from('perfis').select('*').eq('id', claims.sub).maybeSingle()).data;
}

// O que impede a pessoa de usar o site agora (null = nada)
export function bloqueio(v) {
  if (!v || v.perfil.cargo === 'narrador') return null;
  const s = v.situacao || {};
  if (s.situacao === 'pendente') return { tipo: 'pendente' };
  if (s.situacao === 'banido') return { tipo: 'banido', motivo: s.motivo };
  if (s.situacao === 'suspenso') return { tipo: 'suspenso', motivo: s.motivo, ate: s.ate };
  if (s.modo === 'so_equipe' && !s.equipe) return { tipo: 'manutencao' };
  return null;
}
