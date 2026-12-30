'use client';
import Link from 'next/link';
import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { moverPaginas } from '../app/acoes/categorias';

const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const bonito = (p) => p.split('/').join(' › ');

// Escolher várias páginas e mandar todas para uma pasta
export default function MoverVarias({ paginas, pastas }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [de, setDe] = useState('');
  const [sel, setSel] = useState(() => new Set());
  const [para, setPara] = useState(pastas[0] || '');
  const [msg, setMsg] = useState(null);
  const [pend, iniciar] = useTransition();
  const origens = useMemo(() => [...new Set(paginas.map((p) => p.pasta))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [paginas]);
  const vis = paginas.filter((p) => (!de || p.pasta === de || p.pasta.startsWith(de + '/')) && (!q || norm(p.nome).includes(norm(q))));
  const todasVis = vis.length > 0 && vis.every((p) => sel.has(p.nome));
  const alternar = (n) => setSel((s) => { const x = new Set(s); x.has(n) ? x.delete(n) : x.add(n); return x; });
  const marcarVis = () => setSel((s) => { const x = new Set(s); vis.forEach((p) => (todasVis ? x.delete(p.nome) : x.add(p.nome))); return x; });
  const mover = (alvo) => iniciar(async () => {
    setMsg(null);
    const r = await moverPaginas([...sel], alvo);
    if (r.erro) setMsg({ erro: r.erro });
    else { setMsg({ ok: `${sel.size} página${sel.size > 1 ? 's' : ''} ${alvo ? `movida${sel.size > 1 ? 's' : ''} para ${bonito(alvo)}` : `de volta à pasta do .docx`}.` }); setSel(new Set()); router.refresh(); }
  });
  return (
    <section className="card">
      <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>Mover várias páginas</h3>
      <p className="small muted" style={{ margin: '0 0 10px' }}>Marque as páginas, escolha a pasta de destino e clique em Mover. Use o filtro para ver só uma pasta.</p>
      <div className="row" style={{ gap: 6 }}>
        <input className="input" type="search" style={{ flex: '1 1 200px' }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrar por nome…" />
        <select className="input" style={{ flex: '0 1 240px' }} value={de} onChange={(e) => setDe(e.target.value)} aria-label="Pasta atual">
          <option value="">Todas as pastas</option>
          {origens.map((o) => <option key={o} value={o}>{bonito(o)}</option>)}
        </select>
      </div>
      <div className="row small" style={{ justifyContent: 'space-between', margin: '10px 0 6px' }}>
        <label className="check"><input type="checkbox" checked={todasVis} onChange={marcarVis} /> Marcar {vis.length === paginas.length ? 'todas' : `as ${vis.length} mostradas`}</label>
        <span className="muted">{sel.size} marcada{sel.size === 1 ? '' : 's'}{sel.size > 0 && <> · <button className="link-btn" onClick={() => setSel(new Set())}>desmarcar</button></>}</span>
      </div>
      <div className="mover-lista">
        {vis.map((p) => (
          <label key={p.slug} className={`mover-item ${sel.has(p.nome) ? 'on' : ''}`}>
            <input type="checkbox" checked={sel.has(p.nome)} onChange={() => alternar(p.nome)} />
            <span className="mover-nome">{p.nome}</span>
            <span className="small muted">{bonito(p.pasta)}{p.fixa ? ' · movida' : ''}</span>
            <Link href={`/wiki/${p.slug}`} target="_blank" className="small" onClick={(e) => e.stopPropagation()} aria-label={`Abrir ${p.nome}`}>↗</Link>
          </label>
        ))}
        {!vis.length && <p className="small muted" style={{ margin: 8 }}>Nenhuma página com esse filtro.</p>}
      </div>
      <div className="row mover-barra">
        <span className="small">Mover <b>{sel.size}</b> para</span>
        <select className="input" style={{ flex: '0 1 260px' }} value={para} onChange={(e) => setPara(e.target.value)} aria-label="Pasta de destino">
          {pastas.map((p) => <option key={p} value={p}>{bonito(p)}</option>)}
        </select>
        <button className="btn primary" disabled={!sel.size || pend} onClick={() => mover(para)}>{pend ? 'Movendo…' : 'Mover'}</button>
        <button className="btn" disabled={!sel.size || pend} title="Tira a pasta escolhida à mão e volta a usar a categoria do .docx" onClick={() => mover('')}>Voltar à pasta do .docx</button>
      </div>
      {msg?.erro && <div className="msg erro" style={{ marginTop: 8 }}>{msg.erro}</div>}
      {msg?.ok && <div className="msg ok" style={{ marginTop: 8 }}>{msg.ok}</div>}
    </section>
  );
}
