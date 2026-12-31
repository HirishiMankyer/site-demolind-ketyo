'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { clienteNavegador } from '../lib/supabase/browser';
import { emSilencio, soNoSino } from '../lib/avisos';
import { marcarLidas, apagarNotificacao, apagarNotificacoes, marcarLidasDoLink } from '../app/acoes/avisos';
import { somDe, tocar } from '../lib/sons';
import { useFora, marcarNavegacao } from '../lib/useFora';

const quando = (d) => {
  const min = Math.round((Date.now() - new Date(d)) / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  if (min < 1440) return `há ${Math.round(min / 60)} h`;
  return new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' });
};

// Avisos que só contam como vistos quando a pessoa abre aquilo (as Edições, o lembrete), não só a página
const avisoEspecifico = (link) => /[?&](edicoes|lembrete)=/.test(String(link || ''));

export default function Sino({ inicial }) {
  const [qtd, setQtd] = useState(inicial || 0);
  const [aberto, setAberto] = useState(false);
  const [lista, setLista] = useState(null);
  const caixa = useRef(null);
  const router = useRouter();
  const caminho = usePathname();
  // abriu a página (por qualquer caminho): os avisos dela contam como vistos
  useEffect(() => {
    const t = setTimeout(async () => {
      const r = await marcarLidasDoLink(caminho, window.location.search);
      if (r?.n) { setQtd((q) => Math.max(0, q - r.n)); setLista((l) => l && l.map((x) => (String(x.link || '').split('?')[0] === caminho && !avisoEspecifico(x.link) ? { ...x, lida: true } : x))); }
    }, 1200);
    const voltou = () => { if (document.visibilityState === 'visible') marcarLidasDoLink(location.pathname, location.search).then((r) => { if (r?.n) setQtd((q) => Math.max(0, q - r.n)); }); };
    document.addEventListener('visibilitychange', voltou);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', voltou); };
  }, [caminho]);
  useEffect(() => {
    const sb = clienteNavegador();
    if (!sb) return;
    const contar = async () => {
      if (document.visibilityState === 'hidden') return;
      const { count } = await sb.from('notificacoes').select('id', { count: 'exact', head: true }).eq('lida', false).not('tipo', 'in', '(acao_sessao,teste,chat_msg)');
      if (typeof count === 'number') setQtd(count);
    };
    const t = setInterval(contar, 45000);
    document.addEventListener('visibilitychange', contar);
    // aviso novo em tempo real: conta e toca o som escolhido para o tipo
    let canal = null, sons = {}, silencio = null, avisos = {};
    (async () => {
      const { data: { session } } = await sb.auth.getSession();
      const uid = session?.user?.id; if (!uid) return;
      const { data: lp } = await sb.rpc('meu_perfil'); const p = Array.isArray(lp) ? lp[0] : (await sb.from('perfis').select('avisos').eq('id', uid).maybeSingle()).data;
      sons = p?.avisos?.sons || {}; silencio = p?.avisos?.silencio || null; avisos = p?.avisos || {};
      canal = sb.channel('avisos-' + uid).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notificacoes', filter: `perfil=eq.${uid}` }, ({ new: n }) => {
        if (n.tipo === 'teste') return;
        const calado = emSilencio(silencio) || soNoSino(avisos, n.tipo); // "só no sino": aparece, mas não toca
        if (n.tipo === 'acao_sessao' || n.tipo === 'chat_msg') { if (location.pathname !== n.link.split('?')[0] && !calado) tocar(somDe(sons, n.tipo)); return; }
        // já está na página do aviso: conta como visto na hora
        if (document.visibilityState === 'visible' && n.link && location.pathname === n.link.split('?')[0] && !avisoEspecifico(n.link)) { marcarLidasDoLink(location.pathname, location.search); return; }
        setQtd((q) => q + 1);
        if (document.visibilityState === 'visible' && !calado) tocar(somDe(sons, n.tipo));
      }).subscribe();
    })();
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', contar); if (canal) sb.removeChannel(canal); };
  }, []);
  useEffect(() => {
    if (!aberto) return;
    (async () => {
      const { data } = await clienteNavegador().from('notificacoes').select('*').not('tipo', 'in', '(acao_sessao,teste,chat_msg)').order('criada_em', { ascending: false }).limit(15);
      setLista(data || []);
    })();
  }, [aberto]);
  useFora(aberto, () => { setAberto(false); setLixo(false); }, caixa);
  const abrir = async (n) => {
    setAberto(false);
    if (!n.lida) { setQtd((q) => Math.max(0, q - 1)); marcarLidas([n.id]); }
    if (n.link) { marcarNavegacao(); router.push(n.link); }
  };
  const [lixo, setLixo] = useState(false);
  const recarregar = async () => {
    const sb = clienteNavegador();
    const { data } = await sb.from('notificacoes').select('*').not('tipo', 'in', '(acao_sessao,teste,chat_msg)').order('criada_em', { ascending: false }).limit(15);
    setLista(data || []);
    const { count } = await sb.from('notificacoes').select('id', { count: 'exact', head: true }).eq('lida', false).not('tipo', 'in', '(acao_sessao,teste,chat_msg)');
    if (typeof count === 'number') setQtd(count);
  };
  const apagarUma = async (e, n) => { e.preventDefault(); e.stopPropagation(); setLista((l) => l.filter((x) => x.id !== n.id)); if (!n.lida) setQtd((q) => Math.max(0, q - 1)); await apagarNotificacao(n.id); };
  const apagarVarias = async (modo, pergunta) => { setLixo(false); if (!confirm(pergunta)) return; await apagarNotificacoes(modo); await recarregar(); router.refresh(); };
  const todas = async () => { setQtd(0); setLista((l) => l?.map((n) => ({ ...n, lida: true }))); await marcarLidas(null); };
  return (
    <div className="sino" ref={caixa} style={{ position: 'relative' }}>
      <button className="btn btn-ico" aria-label={`Notificações${qtd ? `: ${qtd} novas` : ''}`} aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
      </button>
      {qtd > 0 && <span className="qtd" aria-hidden="true">{qtd > 99 ? '99+' : qtd}</span>}
      {aberto && (
        <div className="avisos-pop" role="dialog" aria-label="Notificações">
          <div className="row" style={{ justifyContent: 'space-between', padding: '10px 14px', borderBottom: '1px solid var(--border)', flexWrap: 'nowrap', gap: 8 }}>
            <b style={{ fontSize: 14 }}>Notificações</b>
            <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
              <button className="btn" style={{ fontSize: 12.5, whiteSpace: 'nowrap' }} onClick={todas} disabled={!qtd}>Marcar como lidas</button>
              <span className="lixo-wrap">
                <button className="btn btn-ico" onClick={() => setLixo(!lixo)} aria-expanded={lixo} disabled={!lista?.length} title="Apagar notificações" aria-label="Apagar notificações">🗑</button>
                {lixo && (
                  <div className="lixo-menu" role="menu">
                    <button role="menuitem" onClick={() => apagarVarias('lidas', 'Apagar todas as notificações que você já viu?')}>Apagar as vistas</button>
                    <button role="menuitem" onClick={() => apagarVarias('antigas', 'Apagar as notificações com mais de 7 dias, mesmo as que você não viu?')}>Apagar as de mais de 7 dias</button>
                    <button role="menuitem" className="perigo" onClick={() => apagarVarias('todas', 'Apagar TODAS as suas notificações? Isso não pode ser desfeito.')}>Apagar tudo</button>
                  </div>
                )}
              </span>
            </span>
          </div>
          {!lista && <p className="small muted" style={{ padding: '0 14px' }}>Carregando…</p>}
          {lista && !lista.length && <p className="small muted" style={{ padding: '0 14px' }}>Nenhuma notificação ainda.</p>}
          {lista?.map((n) => (
            <a key={n.id} href={n.link || '#'} className={`aviso ${n.lida ? '' : 'nova'}`} onClick={(e) => { e.preventDefault(); abrir(n); }}>
              <div className="t">{n.titulo}</div>
              {n.texto && <div className="d">{n.texto}</div>}
              <div className="d">{quando(n.criada_em)}</div>
              {!n.lida && <button className="aviso-x aviso-olho" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setLista((l) => l.map((x) => (x.id === n.id ? { ...x, lida: true } : x))); setQtd((q) => Math.max(0, q - 1)); marcarLidas([n.id]); }} title="Marcar como vista" aria-label="Marcar como vista">👁</button>}
              <button className="aviso-x" onClick={(e) => apagarUma(e, n)} title="Apagar esta notificação" aria-label="Apagar esta notificação">✕</button>
            </a>
          ))}
          <Link href="/notificacoes" className="aviso" style={{ textAlign: 'center', color: 'var(--accent)' }} onClick={() => setAberto(false)}>Ver todas e preferências</Link>
        </div>
      )}
    </div>
  );
}
