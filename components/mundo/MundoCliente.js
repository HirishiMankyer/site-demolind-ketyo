'use client';
import { useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { salvarLocal, salvarForma, mudarPai, apagarLocal, enviarImagem, tirarImagem } from '../../app/acoes/mundo';
import PainelTeste from './PainelTeste';
import DialogoNPC from './DialogoNPC';
import SeletorComo from './SeletorComo';
import OuvirConversa from './OuvirConversa';
import { salvarObjeto, apagarObjeto, imagemObjeto, salvarPosicao, salvarNpc, examinar, salvarConversa } from '../../app/acoes/mundoNpc';

const LARG = 1000, ALT = 700;
const TIPOS = { planeta: 'Planeta', regiao: 'Região', cidade: 'Cidade', bairro: 'Bairro', rua: 'Rua', edificio: 'Edifício', sala: 'Sala', lugar: 'Lugar' };
const CORES = { roxo: 'Roxo', 'verde-agua': 'Verde-água', coral: 'Coral', rosa: 'Rosa', azul: 'Azul', verde: 'Verde', ambar: 'Âmbar', cinza: 'Cinza' };

// centro aproximado de um polígono (para o nome)
function centro(p) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length];
    const f = x1 * y2 - x2 * y1; a += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f;
  }
  if (Math.abs(a) < 1) return [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
  return [cx / (3 * a), cy / (3 * a)];
}

export default function MundoCliente({ local, caminho, filhos, netos, visitados, equipe, relogio, destinos, objetos = [], npcs = [], conversas = [], como = { como: 0, opcoes: [] }, logado = false }) {
  const router = useRouter();
  const [pend, iniciar] = useTransition();
  const [msg, setMsg] = useState(null);
  const [desenhando, setDesenhando] = useState(null); // id do lugar cuja área está sendo desenhada
  const [pontos, setPontos] = useState([]);
  const svg = useRef(null);
  const [aberto, setAberto] = useState(null);      // { tipo: 'objeto' | 'npc', id }
  const [marcando, setMarcando] = useState(null);  // { tipo, id, nome }: próximo toque no mapa marca a posição
  const painel = useRef(null);
  const [anotado, setAnotado] = useState(null); // id do objeto que acabou de entrar no Diário
  const abrir = (tipo, id) => {
    setAnotado(null);
    if (tipo === 'objeto' && logado) examinar(id).then((r) => { if (r?.diario) setAnotado(id); });
    setAberto({ tipo, id }); setTimeout(() => painel.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 50); };
  const noMapa = [...objetos.map((o) => ({ ...o, tipo: 'objeto' })), ...npcs.map((n) => ({ ...n, tipo: 'npc' })), ...conversas.map((c) => ({ ...c, nome: c.titulo || 'Conversa', icone: '💭', tipo: 'conversa' }))].filter((x) => Array.isArray(x.posicao));
  const objAberto = aberto?.tipo === 'objeto' ? objetos.find((o) => o.id === aberto.id) : null;
  const npcAberto = aberto?.tipo === 'npc' ? npcs.find((n) => n.id === aberto.id) : null;
  const convAberta = aberto?.tipo === 'conversa' ? conversas.find((c) => c.id === aberto.id) : null;
  const vistos = useMemo(() => new Set(visitados), [visitados]);
  const comArea = filhos.filter((f) => Array.isArray(f.forma) && f.forma.length >= 3);
  const temMapa = comArea.length > 0 || local?.imagem || noMapa.length > 0 || (equipe && (desenhando || marcando));
  const fazer = (fn, depois) => iniciar(async () => {
    setMsg(null);
    const r = await fn();
    if (r?.erro) setMsg({ erro: r.erro }); else { if (depois) depois(r); router.refresh(); }
  });

  const clicarMapa = (e) => {
    if ((!desenhando && !marcando) || !svg.current) return;
    const pt = svg.current.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.current.getScreenCTM().inverse());
    const ponto = [Math.round(p.x), Math.round(p.y)];
    if (marcando) { const m = marcando; setMarcando(null); fazer(() => salvarPosicao(m.tipo, m.id, ponto)); return; }
    setPontos((l) => [...l, ponto]);
  };
  const comecarMarcar = (tipo, x) => { setMarcando({ tipo, id: x.id, nome: x.nome }); setDesenhando(null); if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const comecarDesenho = (f) => { setDesenhando(f.id); setPontos(Array.isArray(f.forma) ? f.forma : []); setMsg(null); if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const alvo = filhos.find((f) => f.id === desenhando);

  return (
    <div className="wrap mundo">
      <nav className="mundo-trilha" aria-label="Onde você está">
        <Link href="/mundo">Mundo</Link>
        {caminho.map((l) => <span key={l.id}> › {l.id === local?.id ? <b>{l.nome}</b> : <Link href={`/mundo/${l.id}`}>{l.nome}</Link>}</span>)}
      </nav>
      <header className="mundo-cab">
        <h1>{local?.icone ? <span aria-hidden="true">{local.icone} </span> : null}{local ? local.nome : 'Mundo'}</h1>
        {local && <span className="small muted">{TIPOS[local.tipo]}</span>}
        {equipe && local?.estado === 'rascunho' && <span className="chip aviso">Rascunho</span>}
        {local && <Link className="btn" href={local.pai ? `/mundo/${local.pai}` : '/mundo'}>↩ Voltar</Link>}
        {logado && <Link className="btn" href="/mundo/diario">📔 Diário</Link>}
      </header>
      {logado && <SeletorComo como={como} equipe={equipe} />}

      {equipe && <PainelTeste relogio={relogio} />}

      {desenhando && (
        <div className="mundo-desenho" role="status">
          <b>Desenhando a área de "{alvo?.nome}"</b>: toque no mapa para marcar os cantos ({pontos.length} ponto{pontos.length === 1 ? '' : 's'}).
          <div className="row" style={{ gap: 6, marginTop: 6 }}>
            <button className="btn" disabled={!pontos.length} onClick={() => setPontos((l) => l.slice(0, -1))}>↶ Desfazer ponto</button>
            <button className="btn" disabled={!pontos.length} onClick={() => setPontos([])}>Limpar</button>
            <button className="btn" disabled={pend || (pontos.length > 0 && pontos.length < 3)} onClick={() => fazer(() => salvarForma(desenhando, pontos), () => { setDesenhando(null); setPontos([]); })}>{pontos.length ? 'Salvar área' : 'Salvar sem área'}</button>
            <button className="btn" onClick={() => { setDesenhando(null); setPontos([]); }}>Cancelar</button>
          </div>
        </div>
      )}

      {marcando && (
        <div className="mundo-desenho" role="status">
          <b>Toque no mapa onde fica "{marcando.nome}".</b>
          <div className="row" style={{ gap: 6, marginTop: 6 }}>
            <button className="btn" onClick={() => { const m = marcando; setMarcando(null); fazer(() => salvarPosicao(m.tipo, m.id, null)); }}>Tirar do mapa</button>
            <button className="btn" onClick={() => setMarcando(null)}>Cancelar</button>
          </div>
        </div>
      )}

      {temMapa && (
        <div className={`mundo-mapa ${desenhando || marcando ? 'desenhando' : ''}`}>
          <svg ref={svg} viewBox={`0 0 ${LARG} ${ALT}`} role="img" aria-label={`Mapa de ${local ? local.nome : 'Mundo'}`} onClick={clicarMapa}>
            {local?.imagem
              ? <image href={`/api/mundo/imagem/${local.id}?v=${encodeURIComponent(local.imagem)}`} x="0" y="0" width={LARG} height={ALT} preserveAspectRatio="xMidYMid slice" />
              : <rect x="0" y="0" width={LARG} height={ALT} className="mundo-fundo" />}
            {!local?.imagem && Array.from({ length: 9 }, (_, i) => <line key={'v' + i} x1={(i + 1) * 100} y1="0" x2={(i + 1) * 100} y2={ALT} className="mundo-grade" />)}
            {!local?.imagem && Array.from({ length: 6 }, (_, i) => <line key={'h' + i} x1="0" y1={(i + 1) * 100} x2={LARG} y2={(i + 1) * 100} className="mundo-grade" />)}
            {comArea.filter((f) => f.id !== desenhando).map((f) => {
              const [cx, cy] = centro(f.forma);
              const ir = () => { if (!desenhando) router.push(`/mundo/${f.id}`); };
              return (
                <g key={f.id} className={`mundo-area mc-${f.cor} ${f.estado === 'rascunho' ? 'rascunho' : ''} ${local?.imagem ? 'sobre-imagem' : ''}`} tabIndex={desenhando ? -1 : 0} role="link" aria-label={`${f.nome}${vistos.has(f.id) ? ' (já visitado)' : ''}`}
                  onClick={(e) => { e.stopPropagation(); ir(); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ir(); } }}>
                  <polygon points={f.forma.map((p) => p.join(',')).join(' ')} />
                  <text x={cx} y={cy - (f.icone ? 12 : 0)} textAnchor="middle" dominantBaseline="central" className="mundo-nome">{f.nome}{vistos.has(f.id) ? ' ✓' : ''}</text>
                  {f.icone && <text x={cx} y={cy + 20} textAnchor="middle" dominantBaseline="central" className="mundo-icone">{f.icone}</text>}
                </g>
              );
            })}
            {noMapa.map((x) => {
              const [mx, my] = x.posicao;
              const ir = () => { if (!desenhando && !marcando) abrir(x.tipo, x.id); };
              return (
                <g key={x.tipo + x.id} className={`mundo-marca ${x.tipo} ${x.estado === 'rascunho' ? 'rascunho' : ''}`} tabIndex={desenhando || marcando ? -1 : 0} role="button"
                  aria-label={x.tipo === 'npc' ? `Falar com ${x.nome}` : x.tipo === 'conversa' ? `Ouvir: ${x.nome}` : `Examinar ${x.nome}`}
                  onClick={(e) => { e.stopPropagation(); ir(); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ir(); } }}>
                  <circle cx={mx} cy={my} r="30" />
                  <text x={mx} y={my + 1} textAnchor="middle" dominantBaseline="central" className="mundo-marca-ico">{x.icone || (x.tipo === 'npc' ? '💬' : '🔍')}</text>
                  <text x={mx} y={my + 48} textAnchor="middle" dominantBaseline="central" className="mundo-marca-nome">{x.nome}</text>
                </g>
              );
            })}
            {desenhando && pontos.length > 0 && (
              <g className="mundo-novo">
                {pontos.length >= 3 ? <polygon points={pontos.map((p) => p.join(',')).join(' ')} /> : <polyline points={pontos.map((p) => p.join(',')).join(' ')} />}
                {pontos.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="9" />)}
              </g>
            )}
          </svg>
        </div>
      )}

      {msg?.erro && <div className="msg erro" style={{ margin: '10px 0' }}>{msg.erro}</div>}

      {local?.descricao && <section className="mundo-desc">{local.descricao.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</section>}
      {local?.wiki && <p><Link className="btn" href={`/wiki/${local.wiki}`}>📖 Ler na Wiki</Link></p>}

      {aberto && (
        <div ref={painel} className="mundo-painel">
          {objAberto && (
            <div className="mundo-examinar">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <b>{objAberto.icone ? `${objAberto.icone} ` : '🔍 '}{objAberto.nome}</b>
                <button className="btn" onClick={() => setAberto(null)} aria-label="Fechar">✕</button>
              </div>
              {objAberto.imagem && <img className="mundo-examinar-img" src={`/api/mundo/objeto/${objAberto.id}?v=${encodeURIComponent(objAberto.imagem)}`} alt={objAberto.nome} />}
              {(objAberto.texto || 'Nada de especial.').split(/\n{2,}/).map((t, i) => <p key={i}>{t}</p>)}
              {anotado === objAberto.id && <p className="small mundo-anotado">📔 Anotado no seu Diário.</p>}
              {objAberto.wiki && <Link className="btn" href={`/wiki/${objAberto.wiki}`}>📖 Ler na Wiki</Link>}
            </div>
          )}
          {npcAberto && <DialogoNPC key={npcAberto.id} npc={npcAberto} onFechar={() => setAberto(null)} />}
          {convAberta && <OuvirConversa key={convAberta.id} conversa={convAberta} npcs={npcs} onFechar={() => setAberto(null)} />}
        </div>
      )}

      {(objetos.length > 0 || npcs.length > 0 || conversas.length > 0) && (
        <section className="mundo-lugares">
          <h2>Aqui você encontra</h2>
          <ul>
            {npcs.map((n) => (
              <li key={'n' + n.id} className="mundo-cartao mc-azul">
                <button className="mundo-cartao-link mundo-cartao-botao" onClick={() => abrir('npc', n.id)}>
                  <span className="mundo-cartao-ico" aria-hidden="true">{n.icone || '💬'}</span>
                  <span><b>{n.nome}</b>{n.descricao ? <span className="small muted"> · {n.descricao}</span> : null}</span>
                  <span className="small muted">💬 Falar</span>
                  {equipe && n.estado === 'rascunho' && <span className="chip aviso">Rascunho</span>}
                </button>
                {equipe && <button className="btn" onClick={() => comecarMarcar('npc', n)}>📍 {n.posicao ? 'Mover no mapa' : 'Marcar no mapa'}</button>}
                {equipe && <Link className="btn" href={`/mundo/npc/${n.id}`}>✏ Falas e NPC</Link>}
              </li>
            ))}
            {conversas.map((c) => (
              <li key={'c' + c.id} className="mundo-cartao mc-rosa">
                <button className="mundo-cartao-link mundo-cartao-botao" onClick={() => abrir('conversa', c.id)}>
                  <span className="mundo-cartao-ico" aria-hidden="true">💭</span>
                  <span><b>{c.titulo || 'Uma conversa'}</b>{c.npcs?.length ? <span className="small muted"> · {c.npcs.join(', ')}</span> : null}</span>
                  <span className="small muted">👂 Ouvir{c.ouvida ? ' (já ouviu)' : ''}</span>
                  {equipe && c.estado === 'rascunho' && <span className="chip aviso">Rascunho</span>}
                </button>
                {equipe && <button className="btn" onClick={() => comecarMarcar('conversa', { id: c.id, nome: c.titulo || 'Conversa', posicao: c.posicao })}>📍 {c.posicao ? 'Mover no mapa' : 'Marcar no mapa'}</button>}
                {equipe && <Link className="btn" href={`/mundo/conversa/${c.id}`}>✏ Editar conversa</Link>}
              </li>
            ))}
            {objetos.map((o) => (
              <li key={'o' + o.id} className="mundo-cartao mc-ambar">
                <button className="mundo-cartao-link mundo-cartao-botao" onClick={() => abrir('objeto', o.id)}>
                  <span className="mundo-cartao-ico" aria-hidden="true">{o.icone || '🔍'}</span>
                  <span><b>{o.nome}</b></span>
                  <span className="small muted">👁 Examinar</span>
                  {equipe && o.estado === 'rascunho' && <span className="chip aviso">Rascunho</span>}
                </button>
                {equipe && <button className="btn" onClick={() => comecarMarcar('objeto', o)}>📍 {o.posicao ? 'Mover no mapa' : 'Marcar no mapa'}</button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(filhos.length > 0 || equipe) && (
        <section className="mundo-lugares">
          <h2>{local ? `Lugares em ${local.nome}` : 'Lugares'}</h2>
          {!filhos.length && <p className="small muted">{local ? 'Nenhum lugar dentro daqui ainda.' : 'O Mundo ainda está vazio.'}{equipe ? ' Use "Novo lugar aqui" para começar.' : ''}</p>}
          <ul>
            {filhos.map((f) => (
              <li key={f.id} className={`mundo-cartao mc-${f.cor}`}>
                <Link href={`/mundo/${f.id}`} className="mundo-cartao-link">
                  <span className="mundo-cartao-ico" aria-hidden="true">{f.icone || '◆'}</span>
                  <span><b>{f.nome}</b> <span className="small muted">{TIPOS[f.tipo]}{netos[f.id] ? ` · ${netos[f.id]} lugar${netos[f.id] === 1 ? '' : 'es'}` : ''}</span></span>
                  {vistos.has(f.id) && <span className="small muted" title="Você já esteve aqui">✓ visitado</span>}
                  {equipe && f.estado === 'rascunho' && <span className="chip aviso">Rascunho</span>}
                </Link>
                {equipe && <button className="btn" onClick={() => comecarDesenho(f)} title="Marcar onde este lugar fica no mapa">✏ {f.forma ? 'Redesenhar área' : 'Desenhar área'}</button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {equipe && <Editor local={local} destinos={destinos} pend={pend} fazer={fazer} router={router} objetos={objetos} />}
    </div>
  );
}

function CamposLocal({ inicial, onSalvar, pend, rotulo }) {
  const [c, setC] = useState({ nome: '', tipo: 'lugar', cor: 'roxo', icone: '', descricao: '', wiki: '', ordem: 0, estado: 'rascunho', ...inicial });
  const m = (k) => (e) => setC((x) => ({ ...x, [k]: e.target.value }));
  return (
    <form className="mundo-form" onSubmit={(e) => { e.preventDefault(); onSalvar(c); }}>
      <label>Nome<input className="input" value={c.nome} onChange={m('nome')} maxLength={80} required /></label>
      <div className="row" style={{ gap: 8 }}>
        <label>Tipo<select className="input" value={c.tipo} onChange={m('tipo')}>{Object.entries(TIPOS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label>Cor no mapa<select className="input" value={c.cor} onChange={m('cor')}>{Object.entries(CORES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label>Ícone<input className="input" value={c.icone} onChange={m('icone')} maxLength={8} placeholder="ex.: 🏫" style={{ width: 90 }} /></label>
        <label>Ordem<input className="input" type="number" value={c.ordem} onChange={m('ordem')} style={{ width: 80 }} /></label>
      </div>
      <label>Descrição<textarea className="input" rows={5} value={c.descricao} onChange={m('descricao')} maxLength={6000} placeholder="O que a pessoa vê ao chegar. Deixe uma linha em branco entre os parágrafos." /></label>
      <div className="row" style={{ gap: 8 }}>
        <label style={{ flex: 1 }}>Wiki ligada (nome da página)<input className="input" value={c.wiki || ''} onChange={m('wiki')} placeholder="ex.: Zerone" /></label>
        <label>Situação<select className="input" value={c.estado} onChange={m('estado')}><option value="rascunho">Rascunho (só Equipe vê)</option><option value="publicado">Publicado (todos veem)</option></select></label>
      </div>
      <button className="btn" disabled={pend}>{pend ? 'Salvando…' : rotulo}</button>
    </form>
  );
}

function CamposObjeto({ inicial, onSalvar, pend, rotulo }) {
  const [c, setC] = useState({ nome: '', icone: '', texto: '', wiki: '', ordem: 0, estado: 'rascunho', diario: true, ...inicial });
  const m = (k) => (e) => setC((x) => ({ ...x, [k]: e.target.value }));
  return (
    <form className="mundo-form" onSubmit={(e) => { e.preventDefault(); onSalvar(c); }}>
      <div className="row" style={{ gap: 8 }}>
        <label style={{ flex: 1 }}>Nome<input className="input" value={c.nome} onChange={m('nome')} maxLength={80} required /></label>
        <label>Ícone<input className="input" value={c.icone} onChange={m('icone')} maxLength={8} placeholder="ex.: 🗿" style={{ width: 90 }} /></label>
        <label>Ordem<input className="input" type="number" value={c.ordem} onChange={m('ordem')} style={{ width: 80 }} /></label>
      </div>
      <label>O que a pessoa descobre ao examinar<textarea className="input" rows={4} value={c.texto} onChange={m('texto')} maxLength={6000} /></label>
      <label className="check small"><input type="checkbox" checked={c.diario !== false} onChange={(e) => setC((x) => ({ ...x, diario: e.target.checked }))} /> Anotar no Diário de quem examinar</label>
      <div className="row" style={{ gap: 8 }}>
        <label style={{ flex: 1 }}>Wiki ligada<input className="input" value={c.wiki || ''} onChange={m('wiki')} /></label>
        <label>Situação<select className="input" value={c.estado} onChange={m('estado')}><option value="rascunho">Rascunho</option><option value="publicado">Publicado</option></select></label>
      </div>
      <button className="btn" disabled={pend}>{pend ? 'Salvando…' : rotulo}</button>
    </form>
  );
}

function CamposNpc({ onSalvar, pend }) {
  const [c, setC] = useState({ nome: '', icone: '', descricao: '', estado: 'rascunho' });
  const m = (k) => (e) => setC((x) => ({ ...x, [k]: e.target.value }));
  return (
    <form className="mundo-form" onSubmit={(e) => { e.preventDefault(); onSalvar(c); }}>
      <div className="row" style={{ gap: 8 }}>
        <label style={{ flex: 1 }}>Nome<input className="input" value={c.nome} onChange={m('nome')} maxLength={80} required /></label>
        <label>Ícone<input className="input" value={c.icone} onChange={m('icone')} maxLength={8} placeholder="ex.: 🧑‍🔧" style={{ width: 90 }} /></label>
      </div>
      <label>Quem é (uma linha, aparece na lista)<input className="input" value={c.descricao} onChange={m('descricao')} maxLength={600} /></label>
      <button className="btn" disabled={pend}>{pend ? 'Criando…' : 'Criar NPC e escrever as falas'}</button>
    </form>
  );
}

function Editor({ local, destinos, pend, fazer, router, objetos = [] }) {
  const [novoObj, setNovoObj] = useState(0);
  const [novo, setNovo] = useState(0);
  const [pai, setPai] = useState(local?.pai ?? '');
  const [apagar, setApagar] = useState(false);
  const arq = useRef(null);
  return (
    <section className="mundo-editor">
      <h2>✏ Editor do Mundo <span className="small muted">(só Narrador e editores)</span></h2>
      <details open={!local}>
        <summary>＋ Novo lugar {local ? `dentro de ${local.nome}` : 'no topo do Mundo'}</summary>
        <CamposLocal key={novo} inicial={{}} pend={pend} rotulo="Criar lugar" onSalvar={(c) => fazer(() => salvarLocal({ ...c, pai: local?.id ?? null }), () => setNovo((n) => n + 1))} />
      </details>
      {local && (
        <>
          <details>
            <summary>＋ Novo NPC aqui</summary>
            <CamposNpc pend={pend} onSalvar={(c) => fazer(() => salvarNpc({ ...c, local: local.id }), (r) => router.push(`/mundo/npc/${r.id}`))} />
          </details>
          <details>
            <summary>＋ Nova conversa entre NPCs (para ouvir)</summary>
            <NovaConversa pend={pend} onSalvar={(titulo) => fazer(() => salvarConversa({ titulo, local: local.id }), (r) => router.push(`/mundo/conversa/${r.id}`))} />
          </details>
          <details>
            <summary>＋ Novo objeto para examinar</summary>
            <CamposObjeto key={'no' + novoObj} inicial={{}} pend={pend} rotulo="Criar objeto" onSalvar={(c) => fazer(() => salvarObjeto({ ...c, local: local.id }), () => setNovoObj((n) => n + 1))} />
          </details>
          {objetos.map((o) => <EditarObjeto key={o.id + o.atualizado_em} o={o} pend={pend} fazer={fazer} />)}
          <details>
            <summary>Editar "{local.nome}"</summary>
            <CamposLocal key={local.id + local.atualizado_em} inicial={local} pend={pend} rotulo="Salvar mudanças" onSalvar={(c) => fazer(() => salvarLocal({ ...c, id: local.id }))} />
          </details>
          <details>
            <summary>Imagem de fundo</summary>
            <p className="small muted" style={{ marginTop: 6 }}>Opcional. Fica no lugar do mapa desenhado pelo site, com as áreas por cima. PNG, JPG ou WEBP até 5 MB; o ideal é no formato 10 × 7.</p>
            <div className="row" style={{ gap: 6 }}>
              <input ref={arq} type="file" accept="image/png,image/jpeg,image/webp" />
              <button className="btn" disabled={pend} onClick={() => { const f = arq.current?.files?.[0]; if (!f) return; const fd = new FormData(); fd.set('id', String(local.id)); fd.set('arquivo', f); fazer(() => enviarImagem(fd), () => { if (arq.current) arq.current.value = ''; }); }}>Enviar imagem</button>
              {local.imagem && <button className="btn" disabled={pend} onClick={() => fazer(() => tirarImagem(local.id))}>Tirar imagem</button>}
            </div>
          </details>
          <details>
            <summary>Mover para outro lugar</summary>
            <div className="row" style={{ gap: 6, marginTop: 6 }}>
              <select className="input" value={pai ?? ''} onChange={(e) => setPai(e.target.value)} aria-label="Novo lugar de cima">
                <option value="">Topo do Mundo</option>
                {destinos.map((d) => <option key={d.id} value={d.id}>{d.rotulo}</option>)}
              </select>
              <button className="btn" disabled={pend || String(pai ?? '') === String(local.pai ?? '')} onClick={() => fazer(() => mudarPai(local.id, pai || null))}>Mover</button>
            </div>
            <p className="small muted">Ao mover, a área no mapa antigo é apagada: desenhe de novo no mapa novo.</p>
          </details>
          <details>
            <summary>Apagar "{local.nome}"</summary>
            {!apagar ? <button className="btn perigo" style={{ marginTop: 6 }} onClick={() => setApagar(true)}>Apagar este lugar</button> : (
              <div className="caixa-perigo" style={{ marginTop: 6 }}>
                Apagar "{local.nome}" de vez? Os objetos, os NPCs (com as falas) e as visitas dele também somem.
                <div className="row" style={{ gap: 6, marginTop: 6 }}>
                  <button className="btn perigo" disabled={pend} onClick={() => fazer(() => apagarLocal(local.id), (r) => router.push(r.pai ? `/mundo/${r.pai}` : '/mundo'))}>Apagar de vez</button>
                  <button className="btn" onClick={() => setApagar(false)}>Cancelar</button>
                </div>
              </div>
            )}
          </details>
        </>
      )}
    </section>
  );
}

function EditarObjeto({ o, pend, fazer }) {
  const arq = useRef(null);
  const [apagar, setApagar] = useState(false);
  return (
    <details>
      <summary>Objeto: {o.icone} {o.nome}{o.estado === 'rascunho' ? ' (rascunho)' : ''}</summary>
      <CamposObjeto inicial={o} pend={pend} rotulo="Salvar objeto" onSalvar={(c) => fazer(() => salvarObjeto({ ...c, id: o.id }))} />
      <div className="row" style={{ gap: 6, marginTop: 8 }}>
        <span className="small">Imagem de perto:</span>
        <input ref={arq} type="file" accept="image/png,image/jpeg,image/webp" />
        <button className="btn" disabled={pend} onClick={() => { const f = arq.current?.files?.[0]; if (!f) return; const fd = new FormData(); fd.set('id', String(o.id)); fd.set('arquivo', f); fazer(() => imagemObjeto(fd)); }}>Enviar</button>
        {o.imagem && <button className="btn" disabled={pend} onClick={() => { const fd = new FormData(); fd.set('id', String(o.id)); fd.set('tirar', '1'); fazer(() => imagemObjeto(fd)); }}>Tirar imagem</button>}
      </div>
      <div style={{ marginTop: 8 }}>
        {!apagar ? <button className="btn perigo" onClick={() => setApagar(true)}>Apagar objeto</button> : (
          <span className="row" style={{ gap: 6 }}><span className="small">Apagar "{o.nome}"?</span><button className="btn perigo" disabled={pend} onClick={() => fazer(() => apagarObjeto(o.id))}>Apagar</button><button className="btn" onClick={() => setApagar(false)}>Cancelar</button></span>
        )}
      </div>
    </details>
  );
}

function NovaConversa({ onSalvar, pend }) {
  const [titulo, setTitulo] = useState('');
  return (
    <form className="mundo-form" onSubmit={(e) => { e.preventDefault(); onSalvar(titulo); }}>
      <p className="small muted" style={{ margin: 0 }}>Dois ou mais NPCs deste lugar conversando. Quem passa pode ouvir; se ficar tempo demais, eles notam. Depois de criar, você escreve as linhas e o que acontece ao ser notado.</p>
      <label>Nome (aparece para todos)<input className="input" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={80} placeholder="ex.: Cochicho no balcão" /></label>
      <button className="btn" disabled={pend}>Criar conversa</button>
    </form>
  );
}
