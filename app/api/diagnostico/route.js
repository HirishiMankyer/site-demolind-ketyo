import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { clienteServidor, adminLigado } from '../../../lib/supabase/server';
import { supabaseLigado } from '../../../lib/supabase/env';

// Mostra onde o login se perde, sem revelar chaves nem tokens.
export async function GET() {
  const store = await cookies();
  const nomes = store.getAll().map((c) => `${c.name} (${c.value.length} caracteres)`).filter((n) => n.startsWith('sb-'));
  const r = { chavePublicavel: supabaseLigado, chaveSecreta: adminLigado, cookiesDeLogin: nomes };
  const sb = await clienteServidor();
  if (sb) {
    const s = await sb.auth.getSession();
    r.sessao = s.data.session ? 'encontrada' : `não encontrada${s.error ? ': ' + s.error.message : ''}`;
    const c = await sb.auth.getClaims();
    r.claims = c.data?.claims ? `ok (cargo do token: ${c.data.claims.role})` : `erro: ${c.error?.message || 'sem dados'}`;
    if (c.data?.claims?.sub) {
      const p = await sb.from('perfis').select('nome, cargo').eq('id', c.data.claims.sub).maybeSingle();
      r.perfil = p.data ? `${p.data.nome} (${p.data.cargo})` : `não encontrado${p.error ? ': ' + p.error.message : ''}`;
      const pr = await sb.from('presenca').select('invisivel, ocultar_local, local, visto_em').eq('id', c.data.claims.sub).maybeSingle();
      r.presenca = pr.data ? pr.data : `não encontrada${pr.error ? ': ' + pr.error.message : ''}`;
      const m = await sb.rpc('marcar_presenca', { p_local: 'testando o diagnóstico' });
      r.marcarPresenca = m.error ? 'erro: ' + m.error.message : 'ok';
      const o = await sb.rpc('membros_online');
      r.membrosOnline = o.error ? 'erro: ' + o.error.message : o.data.map((x) => `${x.nome} (${x.cargo}) ${x.local || ''}`);
    }
  }
  return NextResponse.json(r, { headers: { 'cache-control': 'no-store' } });
}
