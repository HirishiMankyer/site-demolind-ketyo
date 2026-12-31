import Link from 'next/link';

const SIMBOLO = { inteira: ['✓', 'Lida inteira'], parcial: ['◐', 'Leitura em andamento'], atualizada: ['↻', 'Atualizada desde sua leitura'] };

function Folder({ node, current, depth = 0, marcas }) {
  const juntar = (n, s = new Set()) => { n.pages.forEach((p) => s.add(p.slug)); n.children.forEach((c) => juntar(c, s)); return s; };
  const contar = (n) => juntar(n).size; // a mesma página em duas subpastas conta uma vez
  const tem = (n) => n.pages.some((p) => p.slug === current) || n.children.some(tem);
  const total = contar(node);
  const open = tem(node) || (depth === 0 && !current && total > 0);
  return (
    <details open={open} style={{ marginLeft: depth * 12 }}>
      <summary>{node.name} <span className="muted" style={{ fontWeight: 400 }}>({total})</span></summary>
      {node.pages.map((p) => <Link key={p.slug} href={`/wiki/${p.slug}`} className={p.slug === current ? 'on' : ''}>{p.name}{p.estado && p.estado !== 'publicada' && <span className={`tag ${p.estado}`}>{p.estado === 'oculta' ? 'oculta' : 'rascunho'}</span>}{marcas?.[p.slug] && <span className={`marca ${marcas[p.slug]}`} title={SIMBOLO[marcas[p.slug]][1]}>{SIMBOLO[marcas[p.slug]][0]}</span>}</Link>)}
      {node.children.map((c) => <Folder key={c.name} node={c} current={current} depth={depth + 1} marcas={marcas} />)}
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
