import Link from 'next/link';

const SIMBOLO = { inteira: ['✓', 'Lida inteira'], parcial: ['◐', 'Leitura em andamento'], atualizada: ['↻', 'Atualizada desde sua leitura'] };

function Folder({ node, current, depth = 0, marcas }) {
  const total = node.pages.length + node.children.reduce((n, c) => n + c.pages.length, 0);
  const open = node.pages.some((p) => p.slug === current) || node.children.some((c) => c.pages.some((p) => p.slug === current)) || (depth === 0 && !current && total > 0);
  return (
    <details open={open} style={{ marginLeft: depth * 12 }}>
      <summary>{node.name} <span className="muted" style={{ fontWeight: 400 }}>({total})</span></summary>
      {node.children.map((c) => <Folder key={c.name} node={c} current={current} depth={depth + 1} marcas={marcas} />)}
      {node.pages.map((p) => <Link key={p.slug} href={`/wiki/${p.slug}`} className={p.slug === current ? 'on' : ''}>{p.name}{p.estado && p.estado !== 'publicada' && <span className={`tag ${p.estado}`}>{p.estado === 'oculta' ? 'oculta' : 'rascunho'}</span>}{marcas?.[p.slug] && <span className={`marca ${marcas[p.slug]}`} title={SIMBOLO[marcas[p.slug]][1]}>{SIMBOLO[marcas[p.slug]][0]}</span>}</Link>)}
      {total === 0 && <span className="muted" style={{ paddingLeft: 16, display: 'block' }}>Em breve</span>}
    </details>
  );
}

export default function WikiTree({ tree, current, marcas }) {
  return (
    <nav className="tree" aria-label="Páginas da wiki">
      {tree.map((n) => <Folder key={n.name} node={n} current={current} marcas={marcas} />)}
    </nav>
  );
}
