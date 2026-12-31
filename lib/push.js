import 'server-only';
import * as webpush from 'web-push';
import { clienteAdmin } from './supabase/server';
import { emSilencio, soNoSino } from './avisos';

// As chaves do push ficam no banco (config_interna), criadas na primeira vez.
export async function chavesVapid() {
  const sb = clienteAdmin();
  if (!sb) return null;
  const ler = async () => {
    const { data } = await sb.from('config_interna').select('chave, valor').in('chave', ['vapid_publica', 'vapid_privada']);
    const m = Object.fromEntries((data || []).map((r) => [r.chave, r.valor]));
    return m.vapid_publica && m.vapid_privada ? { publica: m.vapid_publica, privada: m.vapid_privada } : null;
  };
  let k = await ler();
  if (!k) {
    const novas = webpush.generateVAPIDKeys();
    await sb.from('config_interna').upsert([{ chave: 'vapid_publica', valor: novas.publicKey }, { chave: 'vapid_privada', valor: novas.privateKey }], { onConflict: 'chave', ignoreDuplicates: true });
    k = await ler();
  }
  return k;
}

export async function enviarPendentes() {
  const sb = clienteAdmin();
  const k = await chavesVapid();
  if (!sb || !k) return { enviados: 0 };
  webpush.setVapidDetails('https://site-demolind-ketyo.vercel.app', k.publica, k.privada);
  const desde = new Date(Date.now() - 86400000).toISOString();
  let { data: pend } = await sb.from('notificacoes').select('id, perfil, tipo, titulo, texto, link').eq('push_enviado', false).gte('criada_em', desde).order('id').limit(300);
  if (!pend?.length) return { enviados: 0 };
  await sb.from('notificacoes').update({ push_enviado: true }).in('id', pend.map((n) => n.id));
  // ações ao vivo: só a última de cada sessão por pessoa (o celular troca o aviso anterior)
  const ultimas = new Map();
  const grupo = (n) => (n.tipo === 'acao_sessao' ? n.link : n.tipo === 'chat_msg' ? n.link.split('#')[0] : null);
  for (const n of pend) if (grupo(n)) ultimas.set(n.perfil + grupo(n), n.id);
  pend = pend.filter((n) => !grupo(n) || ultimas.get(n.perfil + grupo(n)) === n.id);
  const perfis = [...new Set(pend.map((n) => n.perfil))];
  // horário silencioso: o aviso fica só no sino, sem tocar nem vibrar o aparelho
  const { data: prefs } = await sb.from('perfis').select('id, avisos').in('id', perfis);
  const calados = new Set((prefs || []).filter((p) => emSilencio(p.avisos?.silencio)).map((p) => p.id));
  // tipos marcados como "só no sino" também não vão para o aparelho
  const avisosDe = Object.fromEntries((prefs || []).map((p) => [p.id, p.avisos || {}]));
  pend = pend.filter((n) => n.tipo === 'seguranca' || (!calados.has(n.perfil) && !soNoSino(avisosDe[n.perfil], n.tipo)));
  if (!pend.length) return { enviados: 0 };
  const { data: subs } = await sb.from('push_inscricoes').select('*').in('perfil', perfis);
  let enviados = 0; const mortas = [];
  await Promise.all(pend.flatMap((n) => (subs || []).filter((s) => s.perfil === n.perfil).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ titulo: n.titulo, texto: n.texto, link: n.link || '/notificacoes', id: n.id, tag: n.tipo === 'acao_sessao' ? 'dk-ao-vivo-' + n.link : n.tipo === 'chat_msg' ? 'dk-chat-' + n.link.split('#')[0] : undefined }), { TTL: 3600 * 12 });
      enviados++;
    } catch (e) { if (e.statusCode === 404 || e.statusCode === 410) mortas.push(s.endpoint); else console.error('push:', e.statusCode, e.body || e.message); }
  })));
  if (mortas.length) await sb.from('push_inscricoes').delete().in('endpoint', mortas);
  return { enviados };
}
