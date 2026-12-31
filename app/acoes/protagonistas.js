'use server';
import { revalidatePath } from 'next/cache';
import { clienteServidor } from '../../lib/supabase/server';
import { getViewer, ehNarrador } from '../../lib/viewer';
import { slugify } from '../../lib/slug';

import { RPGS_PRINCIPAIS } from '../../lib/rpgs';
const atualizar = () => { revalidatePath('/protagonistas'); revalidatePath('/equipe/membros'); revalidatePath('/membros'); };

export async function salvarProtagonista(_, form) {
  const v = await getViewer();
  if (!ehNarrador(v)) return { erro: 'Só o Narrador cadastra protagonistas.' };
  const sb = await clienteServidor();
  const id = form.get('id') ? Number(form.get('id')) : null;
  const nome = String(form.get('nome') || '').trim();
  const rpg = String(form.get('rpg'));
  if (!nome) return { erro: 'Dê um nome ao protagonista.' };
  if (!RPGS_PRINCIPAIS.includes(rpg)) return { erro: 'Escolha o RPG do protagonista (W.E., P.S. ou C100). O Gaiden não é um RPG: nele entram protagonistas de qualquer RPG.' };
  const wiki = String(form.get('wiki') || '').trim();
  const campos = {
    nome, rpg,
    jogador: form.get('jogador') || null,
    ativo: form.get('ativo') !== 'nao',
    wiki: wiki ? slugify(wiki) : null,
    introducao: String(form.get('introducao') || '').trim().slice(0, 1500),
    no_rpg_desde: form.get('no_rpg_desde') || null
  };
  if (form.get('cor_usar') === 'on' && /^#[0-9a-f]{6}$/i.test(String(form.get('cor')))) campos.cor = String(form.get('cor'));
  else if (form.has('cor')) campos.cor = null;
  const gravar = (c) => (id ? sb.from('protagonistas').update(c).eq('id', id) : sb.from('protagonistas').insert(c));
  let { error } = await gravar(campos);
  if (error && /'cor' column/.test(error.message)) { // banco sem a coluna da cor ainda: salva o resto
    const { cor, ...semCor } = campos;
    ({ error } = await gravar(semCor));
    if (!error && cor) return { erro: 'Salvo, mas sem a cor: rode o protagonistas-cor.sql no Supabase para liberar as cores.' };
  }
  if (error) return { erro: error.message.includes('duplicate') ? `Já existe um protagonista chamado ${nome}.` : error.message };
  atualizar();
  return { ok: id ? 'Protagonista salvo.' : `${nome} foi cadastrado.` };
}

export async function apagarProtagonista(id) {
  const v = await getViewer();
  if (!ehNarrador(v)) return { erro: 'Só o Narrador.' };
  const sb = await clienteServidor();
  const { error } = await sb.from('protagonistas').delete().eq('id', Number(id));
  if (error) return { erro: error.message };
  atualizar();
  return { ok: true };
}
