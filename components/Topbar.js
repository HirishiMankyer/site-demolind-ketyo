'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { clienteNavegador } from '../lib/supabase/browser';
import { useEffect, useRef, useState } from 'react';
import Avatar from './Avatar';
import MembrosPanel from './MembrosPanel';
import { useFora } from '../lib/useFora';
import Sino from './Sino';
import ContadorChat from './ContadorChat';
import ContadorPublicacoes from './ContadorPublicacoes';
import ContadorForum from './forum/ContadorForum';
import ContadorSessoes from './ContadorSessoes';
import { sair } from '../app/acoes/auth';
import { salvarTema } from '../app/acoes/conta';

export default function Topbar({ viewer, loginLigado, naoLidas }) {
  const path = usePathname() || '/';
  const router = useRouter();
  // Se a conta mudou em outra aba do mesmo navegador, atualiza esta ao voltar para ela.
  useEffect(() => {
    const sb = clienteNavegador();
    if (!sb) return;
    const conferir = async () => {
      if (document.visibilityState !== 'visible') return;
      const { data } = await sb.auth.getSession();
      const id = data?.session?.user?.id || null;
      if (id !== (viewer?.id || null)) router.refresh();
    };
    window.addEventListener('focus', conferir);
    document.addEventListener('visibilitychange', conferir);
    return () => { window.removeEventListener('focus', conferir); document.removeEventListener('visibilitychange', conferir); };
  }, [viewer?.id, router]);
  // altura do topo, para as telas cheias (sessão e Chat) caberem certinho na janela
  useEffect(() => {
    const t = document.querySelector('.topbar'); if (!t) return;
    const ajustar = () => document.documentElement.style.setProperty('--topo', t.offsetHeight + 'px');
    ajustar(); const ro = new ResizeObserver(ajustar); ro.observe(t);
    return () => ro.disconnect();
  }, []);
  const [dark, setDark] = useState(false);
  const [membros, setMembros] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef(null), painelRef = useRef(null), botaoOnline = useRef(null);
  useFora(menu, () => setMenu(false), menuRef);
  useEffect(() => {
    setDark(document.documentElement.dataset.theme === 'dark');
    try { setMembros(localStorage.getItem('dk-membros') === '1'); } catch {}
  }, []);
  useEffect(() => { document.body.classList.toggle('com-membros', membros); }, [membros]);
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? 'dark' : 'light';
    try { localStorage.setItem('dk-tema', next ? 'dark' : 'light'); } catch {}
    if (viewer) salvarTema(next ? 'dark' : 'light');
  };
  const alternarMembros = () => {
    const n = !membros; setMembros(n);
    try { localStorage.setItem('dk-membros', n ? '1' : '0'); } catch {}
  };
  const on = (p) => (p === '/' ? path === '/' : path.startsWith(p)) ? 'on' : '';
  const equipe = viewer && ['narrador', 'editor'].includes(viewer.cargo);
  return (
    <>
      <header className="topbar">
        <Link href="/" className="brand">Demolind Ketyo</Link>
        {(viewer || !loginLigado) && <nav className="nav" aria-label="Principal">
          <Link href="/" className={on('/')}>Início</Link>
          <Link href="/wiki" className={on('/wiki')}>Wiki</Link>
          <Link href="/sessoes" className={on('/sessoes')}>Sessões{viewer && <ContadorSessoes />}</Link>
          {viewer && <Link href="/chat" className={on('/chat')}>Chat<ContadorChat /></Link>}
          {viewer && <Link href="/noticias" className={on('/noticias')}>Notícias<ContadorPublicacoes aba="noticias" /></Link>}
          {viewer && <Link href="/extras" className={on('/extras')}>Extras<ContadorPublicacoes aba="extras" /></Link>}
          {viewer && <Link href="/forum" className={on('/forum')}>Fórum<ContadorForum /></Link>}
          {viewer && <Link href="/mundo" className={on('/mundo')}>Mundo</Link>}
          <Link href="/biblioteca" className={on('/biblioteca')}>Biblioteca</Link>
          <Link href="/protagonistas" className={on('/protagonistas')}>Protagonistas</Link>
          <Link href="/membros" className={on('/membros')}>Membros</Link>
          {equipe && <Link href="/equipe" className={on('/equipe')}>Equipe</Link>}
        </nav>}
        <div className="topo-acoes">
        <form action="/busca" className="busca-top so-largo" role="search"><input className="input" name="q" placeholder="🔍 Buscar…" aria-label="Buscar no site" /></form>
        <Link href="/busca" className="btn btn-ico so-estreito" aria-label="Buscar" title="Buscar">🔍</Link>
        {loginLigado && <button ref={botaoOnline} className="btn btn-online" onClick={alternarMembros} aria-pressed={membros} title="Quem está on-line"><span className="so-estreito" aria-hidden="true">👥</span><span className="so-largo">On-line</span></button>}
        <button className="btn btn-ico" onClick={toggle} aria-label={dark ? 'Mudar para o tema claro' : 'Mudar para o tema escuro'} title={dark ? 'Tema claro' : 'Tema escuro'}>{dark ? '☀️' : '🌙'}</button>
        {viewer && <Sino inicial={naoLidas} />}
        {loginLigado && (viewer ? (
          <details className="conta-menu" ref={menuRef} open={menu} onToggle={(e) => setMenu(e.currentTarget.open)}>
            <summary><Avatar perfil={viewer} /><span>{viewer.nome}</span></summary>
            <div className="pop" onClick={(e) => { if (e.target.closest('a')) setMenu(false); }}>
              <Link href={`/membros/${viewer.id}`}>Meu perfil</Link>
              <Link href="/conta">Minha conta</Link>
              <Link href="/notificacoes">Notificações</Link>
              {equipe && <Link href="/equipe">Painel da equipe</Link>}
              <form action={sair}><button type="submit" style={{ width: '100%' }}>Sair</button></form>
            </div>
          </details>
        ) : (
          <Link href={`/entrar?para=${encodeURIComponent(path)}`} className="btn primary">Entrar</Link>
        ))}
        </div>
      </header>
      {loginLigado && membros && <MembrosPanel onClose={alternarMembros} dentro={[botaoOnline]} narrador={viewer?.cargo === 'narrador'} equipe={['narrador', 'editor'].includes(viewer?.cargo)} eu={viewer?.id} />}
    </>
  );
}
