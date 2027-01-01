import Link from 'next/link';

// Barra de abas no topo da página (GERAL · PODER · RANKAGI …), como as subpáginas do Fandom
export default function BarraAbas({ abas, atual }) {
  if (!abas?.length) return null;
  return (
    <nav className="barra-abas" aria-label="Abas da página">
      {abas.map((a) => (
        <Link key={a.slug} href={a.href || `/wiki/${a.slug}`} className={`aba ${a.slug === atual ? 'on' : ''} ${a.estado !== 'publicada' ? 'aba-oculta' : ''}`} aria-current={a.slug === atual ? 'page' : undefined}>{a.nome}</Link>
      ))}
    </nav>
  );
}
