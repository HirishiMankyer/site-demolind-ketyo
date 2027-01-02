'use server';
import { revalidatePath } from 'next/cache';
import { clienteServidor, clienteAdmin } from '../../lib/supabase/server';
import { getViewer, ehEquipe } from '../../lib/viewer';
import { slugify } from '../../lib/slug';
import { cookies } from 'next/headers';
import { limparCondicoes, limparEfeitos } from '../../lib/mundoCond';

const atualizar = () => revalidatePath('/mundo', 'layout');
const erroSql = (e) => (/efeitos|variante_de|humor_volta|mundo_conversas|mundo_humor|mundo_ouvir|mundo_notado/.test(e.message) ? 'Falta rodar o mundo-consequencias.sql no Supabase.' : /condicoes|saudacao|nota_diario|diario|mundo_examinar|mundo_progresso/.test(e.message) ? 'Falta rodar o mundo-condicoes.sql no Supabase.' : /mundo_(objetos|npcs|retratos|falas|respostas)|mundo_fala/.test(e.message) ? 'Falta rodar o mundo-npcs.sql no Supabase.' : e.message);
async function equipe() {
  const v = await getViewer();
  if (!ehEquipe(v)) return { erro: 'Só o Narrador e os editores mexem no Mundo.' };
  return { v, sb: await clienteServidor() };
}
const txt = (s, n) => String(s || '').slice(0, n);
const num = (x) => (Number.isFinite(Number(x)) ? Math.round(Number(x)) : 0);
const TIPOS_IMG = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
async function subir(arq, pasta) {
  if (!arq || typeof arq === 'string' || !arq.size) return { erro: 'Escolha uma imagem.' };
  if (!TIPOS_IMG[arq.type]) return { erro: 'Use PNG, JPG ou WEBP.' };
  if (arq.size > 5 * 1024 * 1024) return { erro: 'A imagem passa de 5 MB.' };
  const admin = clienteAdmin();
  if (!admin) return { erro: 'O servidor está sem a chave do Supabase.' };
  const caminho = `${pasta}/${Date.now()}.${TIPOS_IMG[arq.type]}`;
  const { error } = await admin.storage.from('mundo').upload(caminho, arq, { contentType: arq.type });
  return error ? { erro: error.message } : { caminho, admin };
}
const tirar = async (caminhos) => { const l = caminhos.filter(Boolean); if (l.length) await clienteAdmin()?.storage.from('mundo').remove(l); };

// ---------- objetos ----------
export async function salvarObjeto(d) {
  try {
    const { sb, erro } = await equipe(); if (erro) return { erro };
    const nome = txt(d.nome, 80).trim();
    if (!nome) return { erro: 'Dê um nome ao objeto.' };
    const c = { nome, icone: txt(d.icone, 8).trim(), texto: txt(d.texto, 6000), wiki: d.wiki ? slugify(String(d.wiki)).slice(0, 120) || null : null, ordem: num(d.ordem), estado: d.estado === 'publicado' ? 'publicado' : 'rascunho', diario: d.diario !== false };
    const { data, error } = d.id ? await sb.from('mundo_objetos').update(c).eq('id', Number(d.id)).select('id').single() : await sb.from('mundo_objetos').insert({ ...c, local: Number(d.local) }).select('id').single();
    if (error) return { erro: erroSql(error) };
    atualizar();
    return { ok: true, id: data.id };
  } catch (e) { return { erro: e.message }; }
}
export async function apagarObjeto(id) {
  try {
    const { sb, erro } = await equipe(); if (erro) return { erro };
    const { data } = await sb.from('mundo_objetos').select('imagem').eq('id', Number(id)).maybeSingle();
    const { error } = await sb.from('mundo_objetos').delete().eq('id', Number(id));
    if (error) return { erro: erroSql(error) };
    await tirar([data?.imagem]);
    atualizar();
    return { ok: true };
  } catch (e) { return { erro: e.message }; }
}
export async function imagemObjeto(form) {
  try {
    const { sb, erro } = await equipe(); if (erro) return { erro };
    const id = Number(form.get('id'));
    const { data: o } = await sb.from('mundo_objetos').select('imagem').eq('id', id).maybeSingle();
    if (form.get('tirar') === '1') { await sb.from('mundo_objetos').update({ imagem: null }).eq('id', id); await tirar([o?.imagem]); atualizar(); return { ok: true }; }
    const s = await subir(form.get('arquivo'), `objeto/${id}`); if (s.erro) return s;
    const { error } = await sb.from('mundo_objetos').update({ imagem: s.caminho }).eq('id', id);
    if (error) { await tirar([s.caminho]); return { erro: erroSql(error) }; }
    await tirar([o?.imagem]);
    atualizar();
    return { ok: true };
  } catch (e) { return { erro: e.message }; }
}

// posição de um objeto ou NPC no mapa do lugar (nulo tira do mapa)
export async function salvarPosicao(tipo, id, ponto) {
  try {
    const { sb, erro } = await equipe(); if (erro) return { erro };
    const tabela = tipo === 'npc' ? 'mundo_npcs' : tipo === 'conversa' ? 'mundo_conversas' : 'mundo_objetos';
    const p = Array.isArray(ponto) ? [Math.round(Math.min(1000, Math.max(0, Number(ponto[0])))), Math.round(Math.min(700, Math.max(0, Number(ponto[1]))))] : null;
    const { error } = await sb.from(tabela).update({ posicao: p }).eq('id', Number(id));
    if (error) return { erro: erroSql(error) };
    atualizar();
    return { ok: true };
  } catch (e) { return { erro: e.message }; }
}

// ---------- NPCs ----------
export async function salvarNpc(d) {
  try {
    const { sb, erro } = await equipe(); if (erro) return { erro };
    const nome = txt(d.nome, 80).trim();
    if (!nome) return { erro: 'Dê um nome ao NPC.' };
    const c = { nome, icone: txt(d.icone, 8).trim(), descricao: txt(d.descricao, 600), ordem: num(d.ordem), estado: d.estado === 'publicado' ? 'publicado' : 'rascunho' };
    if (d.humor_volta != null) c.humor_volta = Math.max(0, Math.min(100, num(d.humor_volta)));
    const { data, error } = d.id ? await sb.from('mundo_npcs').update(c).eq('id', Number(d.id)).select('id').single() : await sb.from('mundo_npcs').insert({ ...c, local: Number(d.local) }).select('id').single();
    if (error) return { erro: erroSql(error) };
    atualizar();
    return { ok: true, id: data.id };
  } catch (e) { return { erro: e.message }; }
}
export async function apagarNpc(id) {
  try {
    const { sb, erro } = await equipe(); if (erro) return { erro };
    const { data: n } = await sb.from('mundo_npcs').select('local').eq('id', Number(id)).maybeSingle();
    const { data: rs } = await sb.from('mundo_retratos').select('imagem').eq('npc', Number(id));
    const { error } = await sb.from('mundo_npcs').delete().eq('id', Number(id));
    if (error) return { erro: erroSql(error) };
    await tirar((rs || []).map((r) => r.imagem));
    atualizar();
    return { ok: true, local: n?.local };
  } catch (e) { return { erro: e.message }; }
}
export async function enviarRetrato(form) {
  try {
    const { sb, erro } = await equipe(); if (erro) return { erro };
    const npc = Number(form.get('npc'));
    const nome = txt(form.get('nome'), 40).trim() || 'neutro';
    const s = await subir(form.get('arquivo'), `npc/${npc}`); if (s.erro) return s;
    const { error } = await sb.from('mundo_retratos').insert({ npc, nome, imagem: s.caminho, ordem: num(form.get('ordem')) });
    if (error) { await tirar([s.caminho]); return { erro: erroSql(error) }; }
    atualizar();
    return { ok: true };
  } catch (e) { return { erro: e.message }; }
}
export async function renomearRetrato(id, nome) {
  const { sb, erro } = await equipe(); if (erro) return { erro };
  const { error } = await sb.from('mundo_retratos').update({ nome: txt(nome, 40).trim() || 'neutro' }).eq('id', Number(id));
  if (error) return { erro: erroSql(error) };
  atualizar();
  return { ok: true };
}
export async function apagarRetrato(id) {
  const { sb, erro } = await equipe(); if (erro) return { erro };
  const { data } = await sb.from('mundo_retratos').select('imagem').eq('id', Number(id)).maybeSingle();
  const { error } = await sb.from('mundo_retratos').delete().eq('id', Number(id));
  if (error) return { erro: erroSql(error) };
  await tirar([data?.imagem]);
  atualizar();
  return { ok: true };
}

// ---------- falas e respostas ----------
export async function salvarFala(d) {
  try {
    const { sb, erro } = await equipe(); if (erro) return { erro };
    const c = { titulo: txt(d.titulo, 80), texto: txt(d.texto, 3000), retrato: d.retrato ? Number(d.retrato) : null, ordem: num(d.ordem), condicoes: limparCondicoes(d.condicoes), saudacao: !!d.saudacao, nota_diario: txt(d.nota_diario, 1000).trim() || null, efeitos: limparEfeitos(d.efeitos), variante_de: d.variante_de && Number(d.variante_de) !== Number(d.id) ? Number(d.variante_de) : null };
    if (d.id) {
      const { error } = await sb.from('mundo_falas').update(c).eq('id', Number(d.id));
      if (error) return { erro: erroSql(error) };
      atualizar();
      return { ok: true, id: Number(d.id) };
    }
    const npc = Number(d.npc);
    const { data, error } = await sb.from('mundo_falas').insert({ ...c, npc }).select('id').single();
    if (error) return { erro: erroSql(error) };
    // a primeira fala vira a inicial
    const { data: n } = await sb.from('mundo_npcs').select('fala_inicial').eq('id', npc).maybeSingle();
    if (n && !n.fala_inicial) await sb.from('mundo_npcs').update({ fala_inicial: data.id }).eq('id', npc);
    atualizar();
    return { ok: true, id: data.id };
  } catch (e) { return { erro: e.message }; }
}
export async function apagarFala(id) {
  const { sb, erro } = await equipe(); if (erro) return { erro };
  const { error } = await sb.from('mundo_falas').delete().eq('id', Number(id));
  if (error) return { erro: erroSql(error) };
  atualizar();
  return { ok: true };
}
export async function falaInicial(npc, fala) {
  const { sb, erro } = await equipe(); if (erro) return { erro };
  const { error } = await sb.from('mundo_npcs').update({ fala_inicial: fala ? Number(fala) : null }).eq('id', Number(npc));
  if (error) return { erro: erroSql(error) };
  atualizar();
  return { ok: true };
}
export async function salvarResposta(d) {
  try {
    const { sb, erro } = await equipe(); if (erro) return { erro };
    const texto = txt(d.texto, 400).trim();
    if (!texto) return { erro: 'Escreva a resposta.' };
    const c = { texto, proxima: d.proxima ? Number(d.proxima) : null, ordem: num(d.ordem), condicoes: limparCondicoes(d.condicoes), efeitos: limparEfeitos(d.efeitos) };
    const { error } = d.id ? await sb.from('mundo_respostas').update(c).eq('id', Number(d.id)) : await sb.from('mundo_respostas').insert({ ...c, fala: Number(d.fala) });
    if (error) return { erro: erroSql(error) };
    atualizar();
    return { ok: true };
  } catch (e) { return { erro: e.message }; }
}
export async function apagarResposta(id) {
  const { sb, erro } = await equipe(); if (erro) return { erro };
  const { error } = await sb.from('mundo_respostas').delete().eq('id', Number(id));
  if (error) return { erro: erroSql(error) };
  atualizar();
  return { ok: true };
}

// ---------- conversas entre NPCs que dá para ouvir ----------
export async function salvarConversa(d) {
  try {
    const { sb, erro } = await equipe(); if (erro) return { erro };
    const linhas = (Array.isArray(d.linhas) ? d.linhas : []).slice(0, 60)
      .map((l) => ({ npc: Number(l.npc) > 0 ? Number(l.npc) : null, texto: txt(l.texto, 1000).trim() }))
      .filter((l) => l.texto);
    const c = {
      titulo: txt(d.titulo, 80), linhas,
      intervalo: Math.max(1, Math.min(60, num(d.intervalo) || 5)),
      notar: Math.max(0, Math.min(900, num(d.notar))),
      notado_npc: Number(d.notado_npc) > 0 ? Number(d.notado_npc) : null,
      notado_fala: Number(d.notado_fala) > 0 ? Number(d.notado_fala) : null,
      notado_efeitos: limparEfeitos(d.notado_efeitos),
      nota_diario: txt(d.nota_diario, 1000).trim() || null,
      condicoes: limparCondicoes(d.condicoes),
      ordem: num(d.ordem), estado: d.estado === 'publicado' ? 'publicado' : 'rascunho'
    };
    const { data, error } = d.id ? await sb.from('mundo_conversas').update(c).eq('id', Number(d.id)).select('id').single() : await sb.from('mundo_conversas').insert({ ...c, local: Number(d.local) }).select('id').single();
    if (error) return { erro: erroSql(error) };
    atualizar();
    return { ok: true, id: data.id };
  } catch (e) { return { erro: e.message }; }
}
export async function apagarConversa(id) {
  const { sb, erro } = await equipe(); if (erro) return { erro };
  const { data } = await sb.from('mundo_conversas').select('local').eq('id', Number(id)).maybeSingle();
  const { error } = await sb.from('mundo_conversas').delete().eq('id', Number(id));
  if (error) return { erro: erroSql(error) };
  atualizar();
  return { ok: true, local: data?.local };
}
// painel de teste: mudar o próprio humor com um NPC (para o personagem com que anda)
export async function testeHumor(npc, valor, desbloquear = false) {
  try {
    const { v, erro } = await equipe(); if (erro) return { erro };
    const sb = await clienteServidor();
    const { como } = await contexto(v);
    const { data, error } = await sb.rpc('mundo_teste_humor', { p_npc: Number(npc), p_como: como, p_valor: valor == null ? null : Math.round(Number(valor)), p_desbloquear: !!desbloquear });
    if (error) return { erro: erroSql(error) };
    return { ok: true, ...data };
  } catch (e) { return { erro: e.message }; }
}

// ---------- conversar e examinar (todos) ----------
// com quem a pessoa anda e, para a Equipe, a hora de teste
async function contexto(v) {
  const c = await cookies();
  const como = Number(c.get('dk_mundo_como')?.value || 0) || 0;
  const hora = ehEquipe(v) ? c.get('dk_mundo_hora')?.value || null : null;
  return { como, hora };
}
const limpar = (e) => (/mundo_ouvir|mundo_notado/.test(e.message) && /does not exist/.test(e.message) ? 'Falta rodar o mundo-consequencias.sql no Supabase.' : /mundo_fala|mundo_examinar|function .* does not exist/.test(e.message) ? 'Falta rodar o mundo-condicoes.sql no Supabase.' : e.message.replace(/^.*?: /, ''));
// sem resposta, começa a conversa; com resposta, segue por ela
export async function falar(npc, resposta = null) {
  try {
    const v = await getViewer();
    if (!v) return { erro: 'Entre na sua conta.' };
    const sb = await clienteServidor();
    const { como, hora } = await contexto(v);
    const { data, error } = await sb.rpc('mundo_fala', { p_npc: Number(npc), p_resposta: resposta ? Number(resposta) : null, p_como: como, p_hora: hora });
    if (error) return { erro: limpar(error) };
    return { ok: true, ...data };
  } catch (e) { return { erro: e.message }; }
}
export async function examinar(objeto) {
  try {
    const v = await getViewer();
    if (!v) return { ok: true };
    const sb = await clienteServidor();
    const { como } = await contexto(v);
    const { data, error } = await sb.rpc('mundo_examinar', { p_objeto: Number(objeto), p_como: como });
    if (error) return { erro: limpar(error) };
    return { ok: true, ...data };
  } catch (e) { return { erro: e.message }; }
}

// ouvir uma conversa entre NPCs (marca a hora em que começou)
export async function ouvir(conversa) {
  try {
    const v = await getViewer();
    if (!v) return { erro: 'Entre na sua conta.' };
    const sb = await clienteServidor();
    const { como, hora } = await contexto(v);
    const { data, error } = await sb.rpc('mundo_ouvir', { p_conversa: Number(conversa), p_como: como, p_hora: hora });
    if (error) return { erro: limpar(error) };
    return { ok: true, ...data };
  } catch (e) { return { erro: e.message }; }
}
// a pessoa ficou tempo demais ouvindo: os NPCs notam
export async function notado(conversa) {
  try {
    const v = await getViewer();
    if (!v) return { erro: 'Entre na sua conta.' };
    const sb = await clienteServidor();
    const { como, hora } = await contexto(v);
    const { data, error } = await sb.rpc('mundo_notado', { p_conversa: Number(conversa), p_como: como, p_hora: hora });
    if (error) return { erro: limpar(error) };
    return { ok: true, ...data };
  } catch (e) { return { erro: e.message }; }
}
