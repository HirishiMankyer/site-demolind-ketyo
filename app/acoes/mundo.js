'use server';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { clienteServidor, clienteAdmin } from '../../lib/supabase/server';
import { getViewer, ehEquipe } from '../../lib/viewer';
import { slugify } from '../../lib/slug';
import { TIPOS, CORES, LARG, ALT } from '../../lib/mundo';

const atualizar = () => revalidatePath('/mundo', 'layout');
async function equipe() {
  const v = await getViewer();
  if (!ehEquipe(v)) return { erro: 'Só o Narrador e os editores mexem no Mundo.' };
  return { v, sb: await clienteServidor() };
}
const erroSql = (e) => (/mundo_locais|mundo_visitas/.test(e.message) ? 'Falta rodar o mundo-locais.sql no Supabase.' : e.message);

// Criar ou editar um lugar
export async function salvarLocal(dados) {
  try {
    const { sb, v, erro } = await equipe(); if (erro) return { erro };
    const nome = String(dados.nome || '').trim().slice(0, 80);
    if (!nome) return { erro: 'Dê um nome ao lugar.' };
    const c = {
      nome,
      tipo: TIPOS[dados.tipo] ? dados.tipo : 'lugar',
      descricao: String(dados.descricao || '').slice(0, 6000),
      cor: CORES[dados.cor] ? dados.cor : 'roxo',
      icone: String(dados.icone || '').trim().slice(0, 8),
      wiki: dados.wiki ? slugify(String(dados.wiki)).slice(0, 120) || null : null,
      ordem: Number.isFinite(Number(dados.ordem)) ? Math.round(Number(dados.ordem)) : 0,
      estado: dados.estado === 'publicado' ? 'publicado' : 'rascunho'
    };
    if (dados.id) {
      const { error } = await sb.from('mundo_locais').update(c).eq('id', Number(dados.id));
      if (error) return { erro: erroSql(error) };
      atualizar();
      return { ok: true, id: Number(dados.id) };
    }
    const { data, error } = await sb.from('mundo_locais').insert({ ...c, pai: dados.pai ? Number(dados.pai) : null, criado_por: v.id }).select('id').single();
    if (error) return { erro: erroSql(error) };
    atualizar();
    return { ok: true, id: data.id };
  } catch (e) { return { erro: e.message }; }
}

// Área do lugar no mapa do lugar de cima (pontos em 0..1000 × 0..700); lista vazia tira a área
export async function salvarForma(id, pontos) {
  try {
    const { sb, erro } = await equipe(); if (erro) return { erro };
    const lista = (Array.isArray(pontos) ? pontos : []).slice(0, 200)
      .map(([x, y]) => [Math.round(Math.min(LARG, Math.max(0, Number(x)))), Math.round(Math.min(ALT, Math.max(0, Number(y))))])
      .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
    if (lista.length && lista.length < 3) return { erro: 'A área precisa de pelo menos 3 pontos.' };
    const { error } = await sb.from('mundo_locais').update({ forma: lista.length ? lista : null }).eq('id', Number(id));
    if (error) return { erro: erroSql(error) };
    atualizar();
    return { ok: true };
  } catch (e) { return { erro: e.message }; }
}

export async function mudarPai(id, pai) {
  try {
    const { sb, erro } = await equipe(); if (erro) return { erro };
    const { error } = await sb.from('mundo_locais').update({ pai: pai ? Number(pai) : null, forma: null }).eq('id', Number(id));
    if (error) return { erro: erroSql(error) };
    atualizar();
    return { ok: true };
  } catch (e) { return { erro: e.message }; }
}

export async function apagarLocal(id) {
  try {
    const { sb, erro } = await equipe(); if (erro) return { erro };
    const { data: l } = await sb.from('mundo_locais').select('id, pai, imagem').eq('id', Number(id)).maybeSingle();
    if (!l) return { erro: 'Esse lugar não existe mais.' };
    const { count } = await sb.from('mundo_locais').select('id', { count: 'exact', head: true }).eq('pai', l.id);
    if (count) return { erro: `Esse lugar tem ${count} lugar${count === 1 ? '' : 'es'} dentro. Apague ou mova esses primeiro.` };
    // imagens dos objetos e retratos dos NPCs deste lugar também saem do Storage
    const [{ data: objs }, { data: npcs }] = await Promise.all([
      sb.from('mundo_objetos').select('imagem').eq('local', l.id),
      sb.from('mundo_npcs').select('id').eq('local', l.id)
    ]);
    const npcIds = (npcs || []).map((n) => n.id);
    const { data: rets } = npcIds.length ? await sb.from('mundo_retratos').select('imagem').in('npc', npcIds) : { data: [] };
    const { error } = await sb.from('mundo_locais').delete().eq('id', l.id);
    if (error) return { erro: erroSql(error) };
    const imagens = [l.imagem, ...(objs || []).map((o) => o.imagem), ...(rets || []).map((r) => r.imagem)].filter(Boolean);
    if (imagens.length) await clienteAdmin()?.storage.from('mundo').remove(imagens);
    atualizar();
    return { ok: true, pai: l.pai };
  } catch (e) { return { erro: e.message }; }
}

// Imagem do lugar (fundo do mapa ou da cena): PNG, JPG ou WEBP até 5 MB
export async function enviarImagem(form) {
  try {
    const { sb, erro } = await equipe(); if (erro) return { erro };
    const id = Number(form.get('id'));
    const arq = form.get('arquivo');
    if (!arq || typeof arq === 'string' || !arq.size) return { erro: 'Escolha uma imagem.' };
    const tipos = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
    if (!tipos[arq.type]) return { erro: 'Use PNG, JPG ou WEBP.' };
    if (arq.size > 5 * 1024 * 1024) return { erro: 'A imagem passa de 5 MB.' };
    const { data: l } = await sb.from('mundo_locais').select('id, imagem').eq('id', id).maybeSingle();
    if (!l) return { erro: 'Esse lugar não existe mais.' };
    const admin = clienteAdmin();
    if (!admin) return { erro: 'O servidor está sem a chave do Supabase.' };
    const caminho = `${id}/${Date.now()}.${tipos[arq.type]}`;
    const { error: e1 } = await admin.storage.from('mundo').upload(caminho, arq, { contentType: arq.type });
    if (e1) return { erro: e1.message };
    const { error } = await sb.from('mundo_locais').update({ imagem: caminho }).eq('id', id);
    if (error) { await admin.storage.from('mundo').remove([caminho]); return { erro: erroSql(error) }; }
    if (l.imagem) await admin.storage.from('mundo').remove([l.imagem]);
    atualizar();
    return { ok: true };
  } catch (e) { return { erro: e.message }; }
}
export async function tirarImagem(id) {
  try {
    const { sb, erro } = await equipe(); if (erro) return { erro };
    const { data: l } = await sb.from('mundo_locais').select('imagem').eq('id', Number(id)).maybeSingle();
    await sb.from('mundo_locais').update({ imagem: null }).eq('id', Number(id));
    if (l?.imagem) await clienteAdmin()?.storage.from('mundo').remove([l.imagem]);
    atualizar();
    return { ok: true };
  } catch (e) { return { erro: e.message }; }
}

// ---------- painel de teste (só a Equipe; muda só a própria visão) ----------
const opcoes = { httpOnly: true, sameSite: 'lax', secure: true, path: '/', maxAge: 60 * 60 * 24 * 30 };
export async function testeHora(iso) {
  const { erro } = await equipe(); if (erro) return { erro };
  const c = await cookies();
  if (iso && !Number.isNaN(Date.parse(iso))) c.set('dk_mundo_hora', new Date(iso).toISOString(), opcoes);
  else c.delete('dk_mundo_hora');
  atualizar();
  return { ok: true };
}
export async function testeComoMembro(ligado) {
  const { erro } = await equipe(); if (erro) return { erro };
  const c = await cookies();
  if (ligado) c.set('dk_mundo_membro', '1', opcoes); else c.delete('dk_mundo_membro');
  atualizar();
  return { ok: true };
}
export async function zerarMeuProgresso() {
  const v = await getViewer();
  if (!ehEquipe(v)) return { erro: 'Só a Equipe zera o progresso pelo painel de teste.' };
  const sb = await clienteServidor();
  const { error } = await sb.from('mundo_visitas').delete().eq('perfil', v.id);
  if (error) return { erro: erroSql(error) };
  await sb.from('mundo_progresso').delete().eq('perfil', v.id);
  await sb.from('mundo_diario').delete().eq('perfil', v.id);
  await sb.from('mundo_humor').delete().eq('perfil', v.id);
  atualizar();
  return { ok: true };
}

// Com quem andar no Mundo: 0 = visitante; senão um protagonista seu (a Equipe pode escolher qualquer um, para testar)
export async function andarComo(id) {
  const v = await getViewer();
  if (!v) return { erro: 'Entre na sua conta.' };
  const n = Number(id) || 0;
  const c = await cookies();
  if (!n) { c.delete('dk_mundo_como'); atualizar(); return { ok: true }; }
  const sb = await clienteServidor();
  const { error } = await sb.rpc('mundo_como', { p_como: n });
  if (error) return { erro: /mundo_como/.test(error.message) ? 'Falta rodar o mundo-condicoes.sql no Supabase.' : error.message.replace(/^.*?: /, '') };
  c.set('dk_mundo_como', String(n), opcoes);
  atualizar();
  return { ok: true };
}
