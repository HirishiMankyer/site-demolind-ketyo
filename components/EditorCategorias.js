'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { salvarCategorias } from '../app/acoes/categorias';

// Renomeia em todo lugar: lista de pastas, subpastas, páginas movidas e o mapa de renomes
function renomear(c, antigo, novo) {
  const n = structuredClone(c);
  const troca = (x) => (x === antigo ? novo : x.startsWith(antigo + '/') ? novo + x.slice(antigo.length) : x);
  if (!antigo.includes('/')) {
    n.pastas = n.pastas.map((p) => (p === antigo ? novo : p));
    if (n.subpastas[antigo]) { n.subpastas[novo] = n.subpastas[antigo]; delete n.subpastas[antigo]; }
  } else {
    const [t, s] = antigo.split('/'); const ns = novo.split('/')[1];
    n.subpastas[t] = (n.subpastas[t] || []).map((x) => (x === s ? ns : x));
  }
  for (const k of ['paginas', 'subcategorias']) for (const [a, v] of Object.entries(n[k] || {})) n[k][a] = troca(v);
  for (const [a, v] of Object.entries(n.renomes || {})) n.renomes[a] = troca(v);
  n.renomes[antigo] = novo;
  return n;
}

export default function EditorCategorias({ inicial, contagem, docxCats }) {
  const router = useRouter();
  const [c, setC] = useState(() => ({ renomes: {}, subpastas: {}, subcategorias: {}, paginas: {}, ...inicial }));
  const [sujo, setSujo] = useState(false);
  const [msg, setMsg] = useState(null);
  const [pend, iniciar] = useTransition();
  const [nova, setNova] = useState('');
  const [editando, setEditando] = useState(null); // { caminho, nome }
  const [novaSub, setNovaSub] = useState({});
  const mudar = (fn) => { setC((x) => fn(structuredClone(x))); setSujo(true); setMsg(null); };
  const total = (p) => contagem[p] || 0;
  const salvar = () => iniciar(async () => {
    const r = await salvarCategorias(c);
    if (r.erro) setMsg({ erro: r.erro }); else { setMsg({ ok: 'Categorias salvas. A Wiki já mostra as mudanças.' }); setSujo(false); if (r.conf) setC((x) => ({ ...x, ...r.conf })); router.refresh(); }
  });
  const confirmarNome = () => {
    const nome = editando.nome.replace(/[\/\\]/g, '-').trim();
    if (!nome) return setEditando(null);
    const novoCaminho = editando.caminho.includes('/') ? editando.caminho.split('/')[0] + '/' + nome : nome;
    if (novoCaminho !== editando.caminho) { setC((x) => renomear(x, editando.caminho, novoCaminho)); setSujo(true); }
    setEditando(null);
  };
  const nomeCampo = (caminho, rotulo) => editando?.caminho === caminho ? (
    <span className="row" style={{ gap: 4 }}>
      <input className="input" autoFocus value={editando.nome} maxLength={40} onChange={(e) => setEditando({ ...editando, nome: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') confirmarNome(); if (e.key === 'Escape') setEditando(null); }} style={{ width: 220 }} />
      <button className="btn" onClick={confirmarNome}>OK</button>
    </span>
  ) : <b>{rotulo}</b>;
  const pastasTodas = c.pastas.flatMap((p) => [p, ...(c.subpastas[p] || []).map((s) => `${p}/${s}`)]);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <section className="card">
        <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>Categorias da Wiki</h3>
        <div className="cat-lista">
          {c.pastas.map((p, i) => (
            <div key={p} className="cat-item">
              <div className="row" style={{ justifyContent: 'space-between', gap: 6 }}>
                <span className="row" style={{ gap: 8 }}>{nomeCampo(p, p)} <span className="small muted">{total(p)} página{total(p) === 1 ? '' : 's'}</span></span>
                <span className="row" style={{ gap: 4 }}>
                  <button className="btn btn-ico" title="Subir" disabled={i === 0} onClick={() => mudar((x) => { [x.pastas[i - 1], x.pastas[i]] = [x.pastas[i], x.pastas[i - 1]]; return x; })}>↑</button>
                  <button className="btn btn-ico" title="Descer" disabled={i === c.pastas.length - 1} onClick={() => mudar((x) => { [x.pastas[i + 1], x.pastas[i]] = [x.pastas[i], x.pastas[i + 1]]; return x; })}>↓</button>
                  <button className="btn" onClick={() => setEditando({ caminho: p, nome: p })}>Renomear</button>
                  <button className="btn danger" disabled={total(p) > 0} title={total(p) > 0 ? 'Mova as páginas para outra categoria antes de apagar' : 'Apagar categoria'} onClick={() => mudar((x) => { x.pastas = x.pastas.filter((y) => y !== p); delete x.subpastas[p]; return x; })}>Apagar</button>
                </span>
              </div>
              <div className="cat-subs">
                {(c.subpastas[p] || []).map((s) => (
                  <span key={s} className="cat-sub">
                    <Nome caminho={`${p}/${s}`} rotulo={s} /> <span className="small muted">({total(`${p}/${s}`)})</span>
                    {editando?.caminho !== `${p}/${s}` && <>
                      <button className="link-btn" onClick={() => setEditando({ caminho: `${p}/${s}`, nome: s })}>renomear</button>
                      <button className="chip-x" aria-label={`Apagar subcategoria ${s}`} disabled={total(`${p}/${s}`) > 0} title={total(`${p}/${s}`) > 0 ? 'Tem páginas dentro' : 'Apagar'} onClick={() => mudar((x) => { x.subpastas[p] = x.subpastas[p].filter((y) => y !== s); return x; })}>✕</button>
                    </>}
                  </span>
                ))}
                <span className="row" style={{ gap: 4 }}>
                  <input className="input" style={{ width: 200, padding: '4px 8px', fontSize: 13 }} placeholder="+ subcategoria" value={novaSub[p] || ''} maxLength={40}
                    onChange={(e) => setNovaSub({ ...novaSub, [p]: e.target.value })}
                    onKeyDown={(e) => { if (e.key === 'Enter' && (novaSub[p] || '').trim()) { const s = novaSub[p].replace(/[\/\\]/g, '-').trim(); mudar((x) => { x.subpastas[p] = [...new Set([...(x.subpastas[p] || []), s])]; return x; }); setNovaSub({ ...novaSub, [p]: '' }); } }} />
                </span>
              </div>
            </div>
          ))}
        </div>
        <div className="row" style={{ gap: 6, marginTop: 12 }}>
          <input className="input" style={{ flex: '1 1 240px' }} value={nova} maxLength={40} placeholder="Nova categoria (ex.: Raças)" onChange={(e) => setNova(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') document.getElementById('add-cat')?.click(); }} />
          <button id="add-cat" className="btn" disabled={!nova.trim()} onClick={() => { const n = nova.replace(/[\/\\]/g, '-').trim(); mudar((x) => { if (!x.pastas.includes(n)) x.pastas.push(n); return x; }); setNova(''); }}>Adicionar categoria</button>
        </div>
      </section>

      {docxCats.length > 0 && (
        <section className="card">
          <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>Categorias escritas nos .docx</h3>
          <p className="small muted" style={{ margin: '0 0 10px' }}>Cada .docx diz a categoria dele. Escolha para qual pasta cada uma vai (por exemplo, "Witsi" → Terminologia › Witsis).</p>
          <div style={{ display: 'grid', gap: 6 }}>
            {docxCats.map((d) => (
              <label key={d} className="row" style={{ gap: 8 }}>
                <span style={{ minWidth: 170 }}>{d}</span>
                <select className="input" style={{ maxWidth: 320 }} value={c.subcategorias[d] || ''} onChange={(e) => mudar((x) => { if (e.target.value) x.subcategorias[d] = e.target.value; else delete x.subcategorias[d]; return x; })}>
                  <option value="">Automático (pasta com o mesmo nome)</option>
                  {pastasTodas.map((p) => <option key={p} value={p}>{p.replace('/', ' › ')}</option>)}
                </select>
              </label>
            ))}
          </div>
        </section>
      )}

      <div className="row salvar-cats">
        <button className="btn primary" disabled={!sujo || pend} onClick={salvar}>{pend ? 'Salvando…' : 'Salvar categorias'}</button>
        {sujo && <span className="small muted">Há mudanças não salvas.</span>}
        {msg?.erro && <div className="msg erro">{msg.erro}</div>}
        {msg?.ok && <div className="msg ok">{msg.ok}</div>}
      </div>
    </div>
  );
}
