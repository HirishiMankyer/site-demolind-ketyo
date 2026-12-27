'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function Topbar() {
  const path = usePathname() || '/';
  const [dark, setDark] = useState(false);
  useEffect(() => { setDark(document.documentElement.dataset.theme === 'dark'); }, []);
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? 'dark' : 'light';
    try { localStorage.setItem('dk-tema', next ? 'dark' : 'light'); } catch {}
  };
  const on = (p) => (p === '/' ? path === '/' : path.startsWith(p)) ? 'on' : '';
  return (
    <header className="topbar">
      <Link href="/" className="brand">Demolind Ketyo</Link>
      <nav className="nav" aria-label="Principal">
        <Link href="/" className={on('/')}>Início</Link>
        <Link href="/wiki" className={on('/wiki')}>Wiki</Link>
        <Link href="/sessoes" className={on('/sessoes')}>Sessões</Link>
        <Link href="/biblioteca" className={on('/biblioteca')}>Biblioteca</Link>
      </nav>
      <div className="spacer" />
      <button className="btn" onClick={toggle} aria-pressed={dark}>{dark ? 'Tema claro' : 'Tema escuro'}</button>
    </header>
  );
}
