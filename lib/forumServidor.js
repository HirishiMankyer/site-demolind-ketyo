import 'server-only';
import { clienteServidor } from './supabase/server';
import { getViewer, ehNarrador, ehEquipe } from './viewer';
import { membrosMapa } from './sessoes';

// O que toda página do Fórum precisa: quem está vendo, as seções, as regras e os nomes
export async function baseForum() {
  const [v, sb, mm] = await Promise.all([getViewer(), clienteServidor(), membrosMapa()]);
  const [{ data: secoes, error }, { data: cfg }, { data: aceitou }] = await Promise.all([
    sb.from('forum_secoes').select('*').eq('ativa', true).order('ordem'),
    sb.from('forum_config').select('*').eq('id', 1).maybeSingle(),
    v ? sb.rpc('aceitou_regras_forum', { p: v.id }) : { data: false }
  ]);
  const membros = Object.fromEntries(Object.entries(mm || {}).map(([k, m]) => [k, { ...m, id: k }]));
  return { v, sb, falta: !!error, secoes: secoes || [], cfg, aceitou: !!aceitou, membros, narrador: !!ehNarrador(v), moderador: !!ehEquipe(v) };
}
