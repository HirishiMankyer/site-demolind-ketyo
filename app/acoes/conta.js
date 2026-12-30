'use server';
import { revalidatePath } from 'next/cache';
import { clienteServidor } from '../../lib/supabase/server';
import { getViewer } from '../../lib/viewer';

async function base() {
  const v = await getViewer();
  if (!v) throw new Error('Entre na sua conta primeiro.');
  return { v, sb: await clienteServidor() };
}

const lista = (s) => [...new Set(String(s || '').split(',').map((x) => x.trim()).filter(Boolean))].slice(0, 12);

export async function salvarPerfil(_, form) {
  const { v, sb } = await base();
  const campos = {
    descricao: String(form.get('descricao') || '').slice(0, 2000),
    apelidos: lista(form.get('apelidos')),
    idade: form.get('idade') ? Number(form.get('idade')) : null,
    mostrar_idade: form.get('mostrar_idade') === 'on'
  };
  if (campos.idade !== null && !(campos.idade >= 1 && campos.idade <= 120)) return { erro: 'Idade inválida.' };
  if (!v.perfil.nome_travado) {
    const nome = String(form.get('nome') || '').trim();
    if (nome.length < 2 || nome.length > 40) return { erro: 'O nome precisa ter entre 2 e 40 caracteres.' };
    campos.nome = nome;
  }
  let { error } = await sb.from('perfis').update(campos).eq('id', v.id);
  if (error && /mostrar_idade/.test(error.message)) { delete campos.mostrar_idade; ({ error } = await sb.from('perfis').update(campos).eq('id', v.id)); } // sem o privacidade.sql
  if (error) return { erro: error.message };
  revalidatePath('/', 'layout');
  return { ok: 'Perfil salvo.' };
}

export async function salvarPrivacidade(_, form) {
  const { v, sb } = await base();
  let { error } = await sb.from('presenca').update({
    invisivel: form.get('invisivel') === 'on', ocultar_local: form.get('ocultar_local') === 'on', ocultar_visto: form.get('ocultar_visto') === 'on', ocultar_lidas: form.get('ocultar_lidas') === 'on'
  }).eq('id', v.id);
  if (error && /ocultar_lidas/.test(error.message)) { // banco ainda sem o chats-lidos.sql
    ({ error } = await sb.from('presenca').update({ invisivel: form.get('invisivel') === 'on', ocultar_local: form.get('ocultar_local') === 'on', ocultar_visto: form.get('ocultar_visto') === 'on' }).eq('id', v.id));
  }
  if (error && /ocultar_visto/.test(error.message)) { // banco ainda sem a coluna nova
    const r = await sb.from('presenca').update({ invisivel: form.get('invisivel') === 'on', ocultar_local: form.get('ocultar_local') === 'on' }).eq('id', v.id);
    return r.error ? { erro: r.error.message } : { ok: 'Privacidade salva (falta rodar o offline.sql para ocultar o horário de saída).' };
  }
  if (error) return { erro: error.message };
  revalidatePath('/conta');
  return { ok: 'Privacidade salva.' };
}

export async function salvarTema(tema) {
  const v = await getViewer();
  if (!v || !['light', 'dark'].includes(tema)) return;
  const sb = await clienteServidor();
  await sb.from('perfis').update({ tema }).eq('id', v.id);
}

export async function salvarFoto(url) {
  const { v, sb } = await base();
  if (url && !url.startsWith(`/api/avatar/${v.id}/`)) return { erro: 'Foto inválida.' };
  const { error } = await sb.from('perfis').update({ foto_url: url || null }).eq('id', v.id);
  if (error) return { erro: error.message };
  revalidatePath('/', 'layout');
  return { ok: true };
}

export async function marcarAvisoNome() {
  const { v, sb } = await base();
  await sb.from('nomes_alterados').update({ visto: true }).eq('perfil', v.id).eq('visto', false);
  revalidatePath('/conta');
}

export async function salvarCores(cores) {
  const v = await getViewer();
  if (!v) return { erro: 'Entre na sua conta.' };
  const limpo = {};
  for (const [k, c] of Object.entries(cores || {})) if (/^(narrador|p:.{1,60})$/.test(k) && /^#[0-9a-f]{6}$/i.test(c)) limpo[k] = c;
  const sb = await clienteServidor();
  const { error } = await sb.from('perfis').update({ cores: limpo }).eq('id', v.id);
  return error ? { erro: error.message } : { ok: true };
}
