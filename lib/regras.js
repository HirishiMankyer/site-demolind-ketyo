import 'server-only';
import { cache } from 'react';
import { clienteServidor } from './supabase/server';

// Regras do site e as listas do filtro (para a página Regras e para o aceite no primeiro acesso)
export const regrasDoSite = cache(async () => {
  const sb = await clienteServidor();
  if (!sb) return null;
  const [{ data: r }, { data: termos }] = await Promise.all([
    sb.from('site_textos').select('texto, versao, atualizado_em').eq('chave', 'regras_site').maybeSingle(),
    sb.from('filtro_termos').select('termo, acao').order('termo')
  ]);
  if (!r) return null;
  const lista = (a) => (termos || []).filter((t) => t.acao === a).map((t) => t.termo);
  return { texto: r.texto, versao: r.versao, atualizado_em: r.atualizado_em, termos: { silenciar: lista('silenciar'), bloquear: lista('bloquear') } };
});

// Precisa aceitar? (todos menos o Narrador, quando o texto existe e a versão aceita é antiga)
export function precisaAceitar(v, regras) {
  if (!v || !regras?.texto?.trim() || v.perfil.cargo === 'narrador') return false;
  return (Number(v.perfil.avisos?.regras_site) || 0) < regras.versao;
}
