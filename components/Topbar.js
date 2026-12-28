'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { clienteNavegador } from '../lib/supabase/browser';
import { useEffect, useState } from 'react';
import Avatar from './Avatar';
import MembrosPanel from './MembrosPanel';
import Sino from './Sino';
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
  const [dark, setDark] = useState(false);
  const [membros, setMembros] = useState(false);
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
        <nav className="nav" aria-label="Principal">
          <Link href="/" className={on('/')}>Início</Link>
          <Link href="/wiki" className={on('/wiki')}>Wiki</Link>
          <Link href="/sessoes" className={on('/sessoes')}>Sessões</Link>
          <Link href="/biblioteca" className={on('/biblioteca')}>Biblioteca</Link>
          <Link href="/protagonistas" className={on('/protagonistas')}>Protagonistas</Link>
          <Link href="/membros" className={on('/membros')}>Membros</Link>
          {equipe && <Link href="/equipe" className={on('/equipe')}>Equipe</Link>}
        </nav>
        <div className="spacer" />
        <form action="/busca" className="busca-top" role="search"><input className="input" name="q" placeholder="🔍 Buscar…" aria-label="Buscar no site" /></form>
        {loginLigado && <button className="btn" onClick={alternarMembros} aria-pressed={membros}>On-line</button>}
        <button className="btn" onClick={toggle} aria-pressed={dark}>{dark ? 'Tema claro' : 'Tema escuro'}</button>
        {viewer && <Sino inicial={naoLidas} />}
        {loginLigado && (viewer ? (
          <details className="conta-menu">
            <summary><Avatar perfil={viewer} /><span>{viewer.nome}</span></summary>
            <div className="pop">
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
      </header>
      {loginLigado && membros && <MembrosPanel onClose={alternarMembros} />}
    </>
  );
}
