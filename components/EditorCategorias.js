'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { salvarCategorias } from '../app/acoes/categorias';
import { todasAsPastas, trocaPrefixo, bonito } from '../lib/pastas';

// Renomeia em todo lugar (qualquer nível): lista de pastas, subpastas, páginas movidas e o mapa de renomes
function renomear(c, antigo, novo) {
  const n = structuredClone(c);
  const ps = antigo.split('/'), novoNome = novo.split('/').pop();
  if (ps.length === 1) n.pastas = n.pastas.map((p) => (p === antigo ? novo : p));
  else { const pai = ps.slice(0, -1).join('/'); n.subpastas[pai] = (n.subpastas[pai] || []).map((x) => (x === ps[ps.length - 1] ? novoNome : x)); }
  const subs = {};
  for (const [k, v] of Object.entries(n.subpastas || {})) subs[trocaPrefixo(k, antigo, novo)] = v;
  n.subpastas = subs;
  for (const k of ['paginas', 'subcategorias']) for (const [a, v] of Object.entries(n[k] || {})) n[k][a] = Array.isArray(v) ? v.map((x) => trocaPrefixo(x, antigo, novo)) : trocaPrefixo(v, antigo, novo);
  for (const [a, v] of Object.entries(n.renomes || {})) n.renomes[a] = trocaPrefixo(v, antigo, novo);
  n.renomes[antigo] = novo;
  return n;
}
// Apaga uma subpasta e tudo o que estiver dentro dela (só quando vazia)
function apagarSub(c, cam) {
  const n = structuredClone(c);
  const ps = cam.split('/'); const pai = ps.slice(0, -1).join('/');
  n.subpastas[pai] = (n.subpastas[pai] || []).filter((x) => x !== ps[ps.length - 1]);
  for (const k of Object.keys(n.subpastas)) if (k === cam || k.startsWith(cam + '/')) delete n.subpastas[k];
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
  const alfa = (a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base', numeric: true });
  const ordenar = (x) => { x.pastas.sort(alfa); for (const k of Object.keys(x.subpastas || {})) x.subpastas[k].sort(alfa); return x; };
  const addSub = (pai) => { const s2 = (novaSub[pai] || '').replace(/[\/\\]/g, '-').trim(); if (!s2) return; mudar((x) => { x.subpastas[pai] = [...new Set([...(x.subpastas[pai] || []), s2])]; return x; }); setNovaSub({ ...novaSub, [pai]: '' }); };
  const mudar = (fn) => { setC((x) => ordenar(fn(structuredClone(x)))); setSujo(true); setMsg(null); };
  const total = (p) => contagem[p] || 0;
  const salvar = () => iniciar(async () => {
    const r = await salvarCategorias(c);
    if (r.erro) setMsg({ erro: r.erro }); else { setMsg({ ok: 'Categorias salvas. A Wiki já mostra as mudanças.' }); setSujo(false); if (r.conf) setC((x) => ({ ...x, ...r.conf })); router.refresh(); }
  });
  const confirmarNome = () => {
    const nome = editando.nome.replace(/[\/\\]/g, '-').trim();
    if (!nome) return setEditando(null);
    const novoCaminho = editando.caminho.includes('/') ? editando.caminho.split('/').slice(0, -1).join('/') + '/' + nome : nome;
    if (novoCaminho !== editando.caminho) { setC((x) => ordenar(renomear(x, editando.caminho, novoCaminho))); setSujo(true); }
    setEditando(null);
  };
  const nomeCampo = (caminho, rotulo) => editando?.caminho === caminho ? (
    <span className="row" style={{ gap: 4 }}>
      <input className="input" autoFocus value={editando.nome} maxLength={40} onChange={(e) => setEditando({ ...editando, nome: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') confirmarNome(); if (e.key === 'Escape') setEditando(null); }} style={{ width: 220 }} />
      <button className="btn" onClick={confirmarNome}>OK</button>
    </span>
  ) : <b>{rotulo}</b>;
  const pastasTodas = todasAsPastas(c);
  // subcategorias de uma pasta, cada uma podendo ter as suas (sem limite de níveis)
  const subsDe = (pai, nivel) => (
    <div className="cat-subs" style={{ marginLeft: nivel ? 4 : 0 }}>
      {(c.subpastas[pai] || []).map((s) => { const cam = `${pai}/${s}`; return (
        <div key={s} className="cat-subbloco">
          <span className="cat-sub">
            {nomeCampo(cam, s)} <span className="small muted">({total(cam)})</span>
            {editando?.caminho !== cam && <>
              <button className="link-btn" onClick={() => setEditando({ caminho: cam, nome: s })}>renomear</button>
              <button className="chip-x" aria-label={`Apagar subcategoria ${s}`} disabled={total(cam) > 0} title={total(cam) > 0 ? 'Tem páginas dentro' : 'Apagar'} onClick={() => { setC((x) => apagarSub(x, cam)); setSujo(true); }}>✕</button>
            </>}
          </span>
          {subsDe(cam, nivel + 1)}
        </div>
      ); })}
      <input className="input cat-nova-sub" placeholder={nivel ? '+ sub dentro desta' : '+ subcategoria'} value={novaSub[pai] || ''} maxLength={40}
        onChange={(e) => setNovaSub({ ...novaSub, [pai]: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') addSub(pai); }} />
    </div>
  );

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <section className="card">
        <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>Categorias da Wiki</h3>
        <div className="cat-lista">
          {c.pastas.map((p) => (
            <div key={p} className="cat-item">
              <div className="row" style={{ justifyContent: 'space-between', gap: 6 }}>
                <span className="row" style={{ gap: 8 }}>{nomeCampo(p, p)} <span className="small muted">{total(p)} página{total(p) === 1 ? '' : 's'}</span></span>
                <span className="row" style={{ gap: 4 }}>
                  <button className="btn" onClick={() => setEditando({ caminho: p, nome: p })}>Renomear</button>
                  <button className="btn danger" disabled={total(p) > 0} title={total(p) > 0 ? 'Mova as páginas para outra categoria antes de apagar' : 'Apagar categoria'} onClick={() => mudar((x) => { x.pastas = x.pastas.filter((y) => y !== p); delete x.subpastas[p]; return x; })}>Apagar</button>
                </span>
              </div>
              {subsDe(p, 0)}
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
                  {pastasTodas.map((p) => <option key={p} value={p}>{bonito(p)}</option>)}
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
