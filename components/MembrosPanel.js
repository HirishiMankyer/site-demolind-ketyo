'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import Avatar from './Avatar';
import IconeDispositivo from './IconeDispositivo';
import { clienteNavegador } from '../lib/supabase/browser';
import { useFora, marcarNavegacao } from '../lib/useFora';
import { useFixados, alternarFixado, comFixadosPrimeiro } from '../lib/fixados';
import { rotulosCargo } from '../lib/cargos';
import { mudarCargo } from '../app/acoes/equipe';

const GRUPOS = [['narrador', 'Narrador'], ['editor', 'Editores'], ['jogador', 'Jogadores'], ['leitor', 'Leitores']];
const CARGOS = { narrador: 'Narrador', editor: 'Editor', jogador: 'Jogador', leitor: 'Leitor' };
const TZ = 'America/Sao_Paulo';

function tempo(data) {
  if (!data) return '';
  const meses = Math.floor((Date.now() - new Date(data + 'T12:00:00')) / (30.44 * 86400000));
  if (meses < 1) return 'no RPG há menos de um mês';
  const a = Math.floor(meses / 12), m = meses % 12;
  return 'no RPG há ' + [a && `${a} ${a === 1 ? 'ano' : 'anos'}`, m && `${m} ${m === 1 ? 'mês' : 'meses'}`].filter(Boolean).join(' e ');
}
function saiu(d) {
  if (!d) return 'nunca entrou';
  const min = Math.round((Date.now() - new Date(d)) / 60000);
  if (min < 60) return `saiu há ${Math.max(1, min)} min`;
  const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: TZ });
  const ontem = new Date(Date.now() - 86400000).toLocaleDateString('pt-BR', { timeZone: TZ });
  const dia = new Date(d).toLocaleDateString('pt-BR', { timeZone: TZ });
  const h = new Date(d).toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
  if (dia === hoje) return `saiu hoje às ${h}`;
  if (dia === ontem) return `saiu ontem às ${h}`;
  return `saiu em ${dia} às ${h}`;
}

export default function MembrosPanel({ onClose, dentro = [], narrador = false, equipe = false, eu = null }) {
  const fixados = useFixados();
  const [menu, setMenu] = useState(null); // id do membro com o menu ⋯ aberto
  const menuRef = useRef(null);
  useFora(!!menu, () => setMenu(null), menuRef);
  const painel = useRef(null);
  useFora(true, onClose, painel, ...dentro);
  const [on, setOn] = useState(null);
  const [off, setOff] = useState([]);
  const [fichas, setFichas] = useState({});
  const [verOff, setVerOff] = useState(true);
  const [ficha, setFicha] = useState(null); // { id, top, extra }
  // celular: arrastar o painel para a direita fecha
  const toque = useRef(null);
  const [arraste, setArraste] = useState(0);
  const inicioToque = (e) => { const t = e.touches[0]; toque.current = { x: t.clientX, y: t.clientY, lado: null }; };
  const moverToque = (e) => {
    const k = toque.current; if (!k) return;
    const t = e.touches[0], dx = t.clientX - k.x, dy = t.clientY - k.y;
    if (!k.lado) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; k.lado = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; }
    if (k.lado === 'x') setArraste(Math.max(0, dx));
  };
  const fimToque = () => { if (arraste > 80) onClose(); setArraste(0); toque.current = null; };
  useEffect(() => {
    const sb = clienteNavegador();
    let vivo = true;
    const carregar = async () => {
      const [a, b] = await Promise.all([sb.rpc('membros_online'), sb.rpc('membros_offline')]);
      if (a.error) console.error('on-line:', a.error.message);
      if (!vivo) return;
      setOn(a.data || []); setOff(b.error ? [] : b.data || []);
    };
    carregar();
    const t = setInterval(carregar, 5000); // quem saiu some em ~10 s
    window.addEventListener('dk-presenca', carregar);
    return () => { vivo = false; clearInterval(t); window.removeEventListener('dk-presenca', carregar); };
  }, []);
  // dados do perfil para a fichinha (descrição, apelidos, idade)
  useEffect(() => {
    const ids = [...(on || []), ...off].map((m) => m.id).filter((id) => !fichas[id]);
    if (!ids.length) return;
    const sb = clienteNavegador();
    // a idade vem à parte: só de quem deixou mostrar
    Promise.all([sb.from('perfis').select('id, nome, cargo, foto_url, apelidos, descricao, protagonistas, no_rpg_desde').in('id', ids), sb.rpc('idades_de', { p: ids })])
      .then(([{ data }, { data: idades }]) => {
        if (!data) return;
        const idade = Object.fromEntries((idades || []).map((x) => [x.id, x.idade]));
        setFichas((f) => ({ ...f, ...Object.fromEntries(data.map((p) => [p.id, { ...p, idade: idade[p.id] ?? null }])) }));
      });
  }, [on, off]); // eslint-disable-line
  const mostrar = (m, e, extra) => { if (menu) return; const r = e.currentTarget.getBoundingClientRect(); setFicha((f) => (f?.id === m.id ? f : { id: m.id, top: Math.min(r.top, window.innerHeight - 300), extra })); };
  const item = (m, extra, apagado) => (
    <Link key={m.id} href={`/membros/${m.id}`} className={`membro ${m.invisivel ? 'invis' : ''} ${apagado ? 'apagado' : ''}`}
      onMouseEnter={(e) => mostrar(m, e, extra)} onMouseLeave={() => setFicha(null)} onFocus={(e) => mostrar(m, e, extra)} onBlur={() => setFicha(null)}>
      <span className={apagado ? '' : `dot${m.dispositivo ? ' tem-disp' : ''}`}><Avatar perfil={m} />{!apagado && <IconeDispositivo dispositivo={m.dispositivo} />}</span>
      <span style={{ minWidth: 0 }}>
        <span className="nome">{fixados.includes(m.id) && <span title="Fixado" aria-label="fixado">📌 </span>}{m.nome}{m.invisivel && <span className="tag rascunho">invisível</span>}</span>
        {extra}
      </span>
      {eu && (
        <span className="membro-mais" ref={menu === m.id ? menuRef : undefined} onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>
          <button type="button" className="btn btn-ico" aria-label={`Opções de ${m.nome}`} aria-expanded={menu === m.id} onClick={() => { setFicha(null); setMenu(menu === m.id ? null : m.id); }}>⋯</button>
          {menu === m.id && (
            <span className="lixo-menu membro-menu" role="menu">
              {m.id !== eu && <button role="menuitem" onClick={() => { alternarFixado(m.id); setMenu(null); }}>{fixados.includes(m.id) ? '📌 Desafixar' : '📌 Fixar no topo'}</button>}
              <button role="menuitem" onClick={() => { marcarNavegacao(); setMenu(null); window.location.href = `/membros/${m.id}`; }}>👤 Ver perfil</button>
              {equipe && m.cargo !== 'narrador' && m.id !== eu && <>
                <span className="small muted" style={{ padding: '6px 12px 2px' }}>Silenciar nos chats</span>
                <span className="row" style={{ gap: 4, padding: '0 8px 4px' }}>
                  {[[1, '1 h'], [24, '24 h'], [168, '7 d'], [0, 'tirar']].map(([h, t]) => <button key={h} className="btn" style={{ padding: '4px 8px' }} onClick={async () => { const { error } = await clienteNavegador().rpc('silenciar', { p_perfil: m.id, p_horas: h, p_motivo: null }); alert(error ? error.message : h ? `${m.nome} silenciado por ${t}.` : 'Silêncio retirado.'); setMenu(null); }}>{t}</button>)}
                </span>
              </>}
              {narrador && m.cargo !== 'narrador' && <>
                <span className="small muted" style={{ padding: '6px 12px 2px' }}>Cargo</span>
                {[['leitor', 'Leitor'], ['jogador', 'Jogador'], ['editor', 'Editor']].map(([k, t]) => (
                  <button key={k} role="menuitemradio" aria-checked={m.cargo === k} onClick={async () => { const r = await mudarCargo(m.id, k); if (r?.erro) alert(r.erro); setMenu(null); window.dispatchEvent(new Event('dk-presenca')); }}>{m.cargo === k ? '● ' : '○ '}{t}</button>
                ))}
              </>}
            </span>
          )}
        </span>
      )}
    </Link>
  );
  const f = !menu && ficha && fichas[ficha.id];
  return (
    <>
    <div className="membros-fundo" onClick={onClose} aria-hidden="true" />
 <aside ref={painel} className="membros" aria-label="Membros on-line" onTouchStart={inicioToque} onTouchMove={moverToque} onTouchEnd={fimToque} onTouchCancel={fimToque}
      style={arraste ? { transform: `translateX(${arraste}px)`, transition: 'none' } : undefined}>
      <div className="puxador" aria-hidden="true" />
      <div className="row" style={{ justifyContent: 'space-between', padding: '0 6px' }}>
        <b style={{ fontSize: 14 }}>On-line {on ? `· ${on.length}` : ''}</b>
        <button className="btn" onClick={onClose} aria-label="Fechar lista de membros">✕</button>
      </div>
      {!on && <p className="small muted" style={{ padding: '0 6px' }}>Carregando…</p>}
      {on && !on.length && <p className="small muted" style={{ padding: '0 6px' }}>Ninguém on-line agora.</p>}
      {on && fixados.some((id) => on.some((m) => m.id === id)) && (
        <section>
          <h3>📌 Fixados — {on.filter((m) => fixados.includes(m.id)).length}</h3>
          {comFixadosPrimeiro(on.filter((m) => fixados.includes(m.id)), []).map((m) => item(m, <>{m.protagonistas?.length > 0 && <span className="sub" style={{ display: 'block' }}>🎭 {m.protagonistas.join(', ')}</span>}<span className="sub" style={{ display: 'block' }}>{rotulosCargo(m).join(' · ')}{m.local ? ' · ' + (m.local.startsWith('no Chat') ? 'no Chat' : m.local) : ''}</span></>))}
        </section>
      )}
      {on && GRUPOS.map(([cargo, titulo]) => {
        const g = comFixadosPrimeiro(on.filter((m) => m.cargo === cargo && !fixados.includes(m.id)), fixados);
        if (!g.length) return null;
        return (
          <section key={cargo}>
            <h3>{titulo} — {g.length}</h3>
            {g.map((m) => item(m, <>
              {/* só o essencial: protagonistas, cargo e onde está */}
              {m.protagonistas?.length > 0 && <span className="sub" style={{ display: 'block' }}>🎭 {m.protagonistas.join(', ')}</span>}
              <span className="sub" style={{ display: 'block' }}>{rotulosCargo(m).join(' · ')}{m.local ? ' · ' + (m.local.startsWith('no Chat') ? 'no Chat' : m.local) : ''}{m.local_oculto && <span className="tag oculta">oculto</span>}</span>
            </>))}
          </section>
        );
      })}
      {off.length > 0 && (
        <section>
          <h3><button className="link-btn" style={{ fontSize: 11, letterSpacing: 1, textTransform: 'uppercase', textDecoration: 'none' }} onClick={() => setVerOff(!verOff)} aria-expanded={verOff}>{verOff ? '▾' : '▸'} Off-line — {off.length}</button></h3>
          {verOff && comFixadosPrimeiro(off, fixados).map((m) => item(m, 
            <span className="sub" style={{ display: 'block' }}>{rotulosCargo(m).join(' · ')} · {m.visto_em ? saiu(m.visto_em) : m.visto_oculto ? 'horário oculto' : 'nunca entrou'}{m.visto_oculto && m.visto_em && <span className="tag oculta">oculto</span>}</span>
          , true))}
        </section>
      )}
      {f && (
        <div className="ficha-membro" style={{ top: ficha.top }} role="tooltip">
          <div className="row" style={{ gap: 12, flexWrap: 'nowrap', alignItems: 'flex-start' }}>
            <Avatar perfil={f} grande />
            <div style={{ minWidth: 0 }}>
              <b style={{ fontSize: 16, display: 'block' }}>{f.nome}</b>
              <span className="tag cargo" style={{ marginLeft: 0 }}>{CARGOS[f.cargo]}</span>
              {f.idade && <span className="small muted"> · {f.idade} anos</span>}
              {f.apelidos?.length > 0 && <div className="small muted" style={{ marginTop: 4 }}>Apelidos: {f.apelidos.join(', ')}</div>}
            </div>
          </div>
          {f.protagonistas?.length > 0 && <div className="small" style={{ marginTop: 8 }}><b>{f.protagonistas.join(', ')}</b> <span className="muted">· {tempo(f.no_rpg_desde)}</span></div>}
          {f.descricao && <p className="small" style={{ margin: '8px 0 0', lineHeight: 1.5 }}>{f.descricao.length > 220 ? f.descricao.slice(0, 217).trimEnd() + '…' : f.descricao}</p>}
          <div className="small muted" style={{ marginTop: 8 }}>{ficha.extra}</div>
        </div>
      )}
    </aside>
    </>
  );
}
