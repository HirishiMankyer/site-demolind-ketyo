import Link from 'next/link';

export const anchor = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function mark(text, q) {
  if (!q) return text;
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return text;
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{mark(text.slice(i + q.length), q)}</>;
}

export function Runs({ runs, q, hideLinks }) {
  return runs.map((r, i) => {
    let el = mark(r.t, q);
    if (r.b) el = <strong>{el}</strong>;
    if (r.i) el = <em>{el}</em>;
    if (r.link && !hideLinks) return <Link key={i} href={`/wiki/${r.link}`} className={r.oculta ? 'wl oculta' : 'wl'} data-slug={r.link} title={r.oculta ? 'Wiki oculta: só a equipe vê este link' : undefined}>{el}</Link>;
    return <span key={i}>{el}</span>;
  });
}

const hx = (c) => (c ? '#' + c : undefined);

export function Block({ b, q }) {
  // Tópicos no estilo "faixa que esmaece": a cor de cada um vem do .docx (--c = cor, --e = cor da borda)
  // na Seção a cor é o fundo da faixa; nos outros níveis, a cor de destaque é a da borda (o fundo é claro)
  const cores = (padrao, borda) => ({ '--c': hx(b.fill) || padrao, '--e': hx(b.border) || borda });
  const destaque = (padrao) => ({ '--c': hx(b.border) || hx(b.fill) || padrao });
  if (b.kind === 'h1') return <h2 id={anchor(b.text)} className="dk-h1" style={cores('#3d5c5c', '#00384d')}><span className="dk-h1-t">{b.text}</span></h2>;
  if (b.kind === 'h2') return <h3 id={anchor(b.text)} className="dk-h2" style={destaque('#3d6fb5')}>{b.text}</h3>;
  if (b.kind === 'h3') return <h4 id={anchor(b.text)} className="dk-h3" style={destaque('#2f5fb3')}>{b.text}</h4>;
  if (b.kind === 'h4') return <h5 id={anchor(b.text)} className="dk-h4" style={destaque('#002b80')}>{b.text}</h5>;
  if (/^h[5-6]$/.test(b.kind)) return <h6 id={anchor(b.text)} className="dk-h5" style={destaque('#002b80')}>{b.text}</h6>;
  if (b.kind === 'table') return (
    <table className="dk-table"><tbody>{b.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell.map((runs, k) => <div key={k}><Runs runs={runs} q={q} /></div>)}</td>)}</tr>)}</tbody></table>
  );
  return <p className="dk-p" style={b.align === 'center' ? { textAlign: 'center' } : undefined}><Runs runs={b.runs} q={q} /></p>;
}

// agrupa itens de lista consecutivos
export function group(blocks) {
  const out = [];
  for (const b of blocks) {
    if (b.kind === 'li') {
      const last = out[out.length - 1];
      if (last && last.kind === 'list' && last.ordered === !!b.ordered) last.items.push(b); else out.push({ kind: 'list', ordered: !!b.ordered, items: [b] });
    } else out.push(b);
  }
  return out;
}

export function Blocks({ blocks, q }) {
  return group(blocks).map((b, i) => {
    if (b.kind === 'list') {
      const Tag = b.ordered ? 'ol' : 'ul';
      return <Tag key={i} className="dk-ul">{b.items.map((it, j) => <li key={j} style={{ marginLeft: (it.level || 0) * 22 }}><Runs runs={it.runs} q={q} /></li>)}</Tag>;
    }
    return <Block key={i} b={b} q={q} />;
  });
}
