'use server';
import { revalidatePath } from 'next/cache';
import { clienteServidor } from '../../lib/supabase/server';
import { getViewer } from '../../lib/viewer';
import { tiposEscolhiveis, salasDoMembro, CANAIS_AVISO, MINUTOS_LEMBRETE, EVENTOS_PAUSA } from '../../lib/avisos';
import { RPGS } from '../../lib/rpgs';
import { clienteAdmin } from '../../lib/supabase/server';
import { enviarPendentes } from '../../lib/push';

async function base() {
  const v = await getViewer();
  if (!v) throw new Error('Entre na sua conta primeiro.');
  return { v, sb: await clienteServidor() };
}

export async function salvarAvisos(_, form) {
  try {
    const { v, sb } = await base();
    const atual = v.perfil.avisos || {};
    const modo = ['todas', 'rpgs', 'participo'].includes(form.get('sessoes_modo')) ? form.get('sessoes_modo') : 'todas';
    const hora = (x) => (/^\d\d:\d\d$/.test(String(x || '')) ? String(x) : null);
    // só mexe no que aparece para o cargo da pessoa (o resto fica como estava)
    const tipos = Object.fromEntries(tiposEscolhiveis(v.perfil).map((x) => [x.k, form.get(x.k) === 'on']));
    // "só no sino" (false) ou "sino e aparelho" (true), por tipo
    const push = { ...(atual.push || {}), ...Object.fromEntries(tiposEscolhiveis(v.perfil).map((x) => x.k).filter((k) => form.get('push_' + k) != null).map((k) => [k, form.get('push_' + k) !== 'sino'])) };
    const bModo = form.get('biblioteca_modo') === 'rpgs' ? 'rpgs' : 'todas';
    const bRpgs = form.getAll('biblioteca_rpgs').map(String).filter((r) => RPGS.includes(r));
    const canais = Object.fromEntries(Object.values(CANAIS_AVISO).flat().map(([k]) => [k, form.get('canal_' + k) === 'on']));
    const ok = ['todas', 'mencoes', 'nada'];
    const chat = { ...(atual.chat || {}), ...Object.fromEntries(salasDoMembro(v.perfil).filter((x) => ok.includes(form.get('chat_' + x.k))).map((x) => [x.k, form.get('chat_' + x.k)])) };
    const min = Number(form.get('lembrete_min'));
    const pausa = Object.fromEntries(EVENTOS_PAUSA.map(([k]) => [k, form.get('pausa_' + k) === 'on']));
    const avisos = { ...atual, ...tipos, canais, chat, pausa, push, biblioteca_modo: bModo, biblioteca_rpgs: bRpgs,
      lembrete_min: MINUTOS_LEMBRETE.includes(min) ? String(min) : atual.lembrete_min || '2',
      silencio: { ativo: form.get('silencio_ativo') === 'on', de: hora(form.get('silencio_de')) || '23:00', ate: hora(form.get('silencio_ate')) || '07:00' },
      sessoes_modo: modo, sessoes_rpgs: form.getAll('sessoes_rpgs').map(String).slice(0, 10) };
    const { error } = await sb.from('perfis').update({ avisos }).eq('id', v.id);
    if (error) return { erro: error.message };
    revalidatePath('/notificacoes'); // o formulário volta a mostrar o que foi salvo
    return { ok: 'Preferências salvas.' };
  } catch (e) { return { erro: e.message }; }
}

export async function marcarLidas(ids) {
  try {
    const { v, sb } = await base();
    let q = sb.from('notificacoes').update({ lida: true }).eq('perfil', v.id).eq('lida', false);
    if (Array.isArray(ids)) q = q.in('id', ids.map(Number));
    await q;
    revalidatePath('/notificacoes');
    return { ok: true };
  } catch (e) { return { erro: e.message }; }
}

export async function inscreverPush(sub, aparelho) {
  try {
    const { v, sb } = await base();
    if (!sub?.endpoint?.startsWith('https://') || !sub.keys?.p256dh || !sub.keys?.auth) return { erro: 'Inscrição inválida.' };
    const { error } = await sb.from('push_inscricoes').upsert({ endpoint: sub.endpoint, perfil: v.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth, aparelho: String(aparelho || '').slice(0, 120) });
    if (error) return { erro: error.message };
    return { ok: true };
  } catch (e) { return { erro: e.message }; }
}

export async function removerPush(endpoint) {
  try {
    const { sb } = await base();
    await sb.from('push_inscricoes').delete().eq('endpoint', String(endpoint));
    return { ok: true };
  } catch (e) { return { erro: e.message }; }
}

// Manda um aviso de teste para todos os aparelhos da pessoa.
export async function testarPush() {
  try {
    const { v } = await base();
    const adm = clienteAdmin();
    if (!adm) return { erro: 'Falta a chave secreta do Supabase no Vercel.' };
    const { error } = await adm.from('notificacoes').insert({ perfil: v.id, tipo: 'teste', titulo: '🔔 Teste do Demolind Ketyo', texto: 'Se você está vendo isto, os avisos chegam neste aparelho.', link: '/notificacoes', lida: true });
    if (error) return { erro: error.message };
    const r = await enviarPendentes();
    return r.enviados ? { ok: `Aviso de teste enviado para ${r.enviados} aparelho(s).` } : { erro: 'Nenhum aparelho com avisos ligados nesta conta.' };
  } catch (e) { return { erro: e.message }; }
}

// Sons tocados no site/app aberto, por tipo de aviso (guardados na conta).
export async function salvarSons(sons) {
  try {
    const { v, sb } = await base();
    const limpo = Object.fromEntries(Object.entries(sons || {}).filter(([k, x]) => /^[a-z_]{2,30}$/.test(k) && /^[a-z_]{2,20}$/.test(String(x))).slice(0, 30));
    const { error } = await sb.from('perfis').update({ avisos: { ...(v.perfil.avisos || {}), sons: limpo } }).eq('id', v.id);
    if (error) return { erro: error.message };
    revalidatePath('/notificacoes');
    return { ok: 'Sons salvos.' };
  } catch (e) { return { erro: e.message }; }
}

// Apagar notificações: todas, só as já vistas, ou as com mais de 7 dias (vistas ou não).
export async function apagarNotificacao(id) {
  try {
    const { v, sb } = await base();
    const { error } = await sb.from('notificacoes').delete().eq('perfil', v.id).eq('id', Number(id));
    if (error) return { erro: error.message };
    revalidatePath('/notificacoes');
    return { ok: true };
  } catch (e) { return { erro: e.message }; }
}

export async function apagarNotificacoes(modo) {
  try {
    const { v, sb } = await base();
    let q = sb.from('notificacoes').delete({ count: 'exact' }).eq('perfil', v.id).not('tipo', 'in', '(acao_sessao,teste,chat_msg)');
    if (modo === 'lidas') q = q.eq('lida', true);
    else if (modo === 'antigas') q = q.lt('criada_em', new Date(Date.now() - 7 * 86400000).toISOString());
    else if (modo !== 'todas') return { erro: 'Opção inválida.' };
    const { error, count } = await q;
    if (error) return { erro: error.message };
    revalidatePath('/notificacoes'); revalidatePath('/', 'layout');
    return { ok: count ? `${count} notificação(ões) apagada(s).` : 'Nada para apagar.' };
  } catch (e) { return { erro: e.message }; }
}

// Chat: aceitar as regras e escolher os avisos de cada sala.
export async function aceitarRegras(versao) {
  try {
    const { v, sb } = await base();
    const { error } = await sb.from('perfis').update({ avisos: { ...(v.perfil.avisos || {}), regras_aceitas: Number(versao) || 1 } }).eq('id', v.id);
    return error ? { erro: error.message } : { ok: true };
  } catch (e) { return { erro: e.message }; }
}
export async function salvarAvisosChat(prefs) {
  try {
    const { v, sb } = await base();
    const ok = ['todas', 'mencoes', 'nada'];
    const chat = Object.fromEntries(['publico', 'protagonistas', 'editores', 'privado'].filter((k) => ok.includes(prefs?.[k])).map((k) => [k, prefs[k]]));
    const { error } = await sb.from('perfis').update({ avisos: { ...(v.perfil.avisos || {}), chat } }).eq('id', v.id);
    return error ? { erro: error.message } : { ok: 'Avisos do chat salvos.' };
  } catch (e) { return { erro: e.message }; }
}

// Ao abrir uma página, os avisos que levam a ela contam como vistos (mesmo sem clicar no aviso)
export async function marcarLidasDoLink(caminho, busca = '') {
  try {
    const { v, sb } = await base();
    const c = String(caminho || '').split('#')[0];
    if (!c.startsWith('/')) return { ok: true };
    const { data } = await sb.from('notificacoes').select('id, link').eq('perfil', v.id).eq('lida', false).like('link', c + '%').limit(200);
    const atual = new URLSearchParams(busca || '');
    const ids = (data || []).filter((n) => {
      const [base, q] = String(n.link || '').split('#')[0].split('?');
      if (base !== c) return false;
      // se o aviso aponta para uma sala/conversa específica, só conta quando ela está aberta
      const pedido = new URLSearchParams(q || '');
      for (const k of ['sala', 'conversa', 'edicoes', 'lembrete']) {
        const pv = pedido.get(k);
        if (!pv || pv === atual.get(k)) continue;
        const publicoPadrao = k === 'sala' && pv === 'publico' && !atual.get('sala') && !atual.get('conversa');
        if (!publicoPadrao) return false;
      }
      return true;
    }).map((n) => n.id);
    if (ids.length) await sb.from('notificacoes').update({ lida: true }).in('id', ids);
    return { ok: true, n: ids.length };
  } catch (e) { return { erro: e.message }; }
}
