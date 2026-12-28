'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clienteNavegador } from '../lib/supabase/browser';
import { marcarLidas } from '../app/acoes/avisos';

const quando = (d) => {
  const min = Math.round((Date.now() - new Date(d)) / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  if (min < 1440) return `há ${Math.round(min / 60)} h`;
  return new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' });
};

export default function Sino({ inicial }) {
  const [qtd, setQtd] = useState(inicial || 0);
  const [aberto, setAberto] = useState(false);
  const [lista, setLista] = useState(null);
  const caixa = useRef(null);
  const router = useRouter();
  useEffect(() => {
    const sb = clienteNavegador();
    if (!sb) return;
    const contar = async () => {
      if (document.visibilityState === 'hidden') return;
      const { count } = await sb.from('notificacoes').select('id', { count: 'exact', head: true }).eq('lida', false).neq('tipo', 'acao_sessao');
      if (typeof count === 'number') setQtd(count);
    };
    const t = setInterval(contar, 45000);
    document.addEventListener('visibilitychange', contar);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', contar); };
  }, []);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e) => { if (caixa.current && !caixa.current.contains(e.target)) setAberto(false); };
    document.addEventListener('mousedown', fora);
    (async () => {
      const { data } = await clienteNavegador().from('notificacoes').select('*').neq('tipo', 'acao_sessao').order('criada_em', { ascending: false }).limit(15);
      setLista(data || []);
    })();
    return () => document.removeEventListener('mousedown', fora);
  }, [aberto]);
  const abrir = async (n) => {
    setAberto(false);
    if (!n.lida) { setQtd((q) => Math.max(0, q - 1)); marcarLidas([n.id]); }
    if (n.link) router.push(n.link);
  };
  const todas = async () => { setQtd(0); setLista((l) => l?.map((n) => ({ ...n, lida: true }))); await marcarLidas(null); };
  return (
    <div className="sino" ref={caixa} style={{ position: 'relative' }}>
      <button className="btn btn-ico" aria-label={`Notificações${qtd ? `: ${qtd} novas` : ''}`} aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
      </button>
      {qtd > 0 && <span className="qtd" aria-hidden="true">{qtd > 99 ? '99+' : qtd}</span>}
      {aberto && (
        <div className="avisos-pop" role="dialog" aria-label="Notificações">
          <div className="row" style={{ justifyContent: 'space-between', padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
            <b style={{ fontSize: 14 }}>Notificações</b>
            <button className="btn" onClick={todas} disabled={!qtd}>Marcar todas como lidas</button>
          </div>
          {!lista && <p className="small muted" style={{ padding: '0 14px' }}>Carregando…</p>}
          {lista && !lista.length && <p className="small muted" style={{ padding: '0 14px' }}>Nenhuma notificação ainda.</p>}
          {lista?.map((n) => (
            <a key={n.id} href={n.link || '#'} className={`aviso ${n.lida ? '' : 'nova'}`} onClick={(e) => { e.preventDefault(); abrir(n); }}>
              <div className="t">{n.titulo}</div>
              {n.texto && <div className="d">{n.texto}</div>}
              <div className="d">{quando(n.criada_em)}</div>
            </a>
          ))}
          <Link href="/notificacoes" className="aviso" style={{ textAlign: 'center', color: 'var(--accent)' }} onClick={() => setAberto(false)}>Ver todas e preferências</Link>
        </div>
      )}
    </div>
  );
}
