'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { clienteNavegador } from '../../lib/supabase/browser';
import { enviarImagem } from '../../lib/imagens';
import { useFora } from '../../lib/useFora';
import { rotulosCargo } from '../../lib/cargos';
import { trechos, paragrafos } from '../../lib/fmt';
import { aceitarRegras, salvarAvisosChat } from '../../app/acoes/avisos';
import Avatar from '../Avatar';
import ImagemChat from '../ImagemChat';
import Compositor from '../sessao/Compositor';
import BotaoDenunciar from '../BotaoDenunciar';
import EscolherMembros from './EscolherMembros';

const SALAS = { publico: ['🌐', 'Público', 'Aberto a todos os membros.'], protagonistas: ['⚔️', 'Protagonistas', 'Só protagonistas, editores e o Narrador.'], editores: ['🛡', 'Editores', 'Só os editores e o Narrador.'] };
const PREFS = [['todas', 'Todas as mensagens'], ['mencoes', 'Só quando me citam'], ['nada', 'Nada']];
const PADRAO = { publico: 'mencoes', protagonistas: 'mencoes', editores: 'todas', privado: 'todas' };
const chaveDe = (a) => (a.conversa ? 'c' + a.conversa : 's' + a.sala);
const hora = (d) => { const x = new Date(d), hoje = new Date().toDateString() === x.toDateString(); return x.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', ...(hoje ? {} : { day: '2-digit', month: '2-digit' }), hour: '2-digit', minute: '2-digit' }); };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const lerVisto = (k) => { try { return Number(localStorage.getItem('dk-chat-visto-' + k)) || 0; } catch { return 0; } };
const gravarVisto = (k, id) => { try { if (id > lerVisto(k)) localStorage.setItem('dk-chat-visto-' + k, String(id)); } catch {} };

export default function ChatApp({ salas, eu, equipe, narrador, membros, regras, aceitas, prefsIniciais, inicial }) {
  const sb = useMemo(() => clienteNavegador(), []);
  const [alvo, setAlvo] = useState(inicial?.conversa ? { conversa: Number(inicial.conversa) } : { sala: salas.includes(inicial?.sala) ? inicial.sala : salas[0] });
  const [conversas, setConversas] = useState([]);
  const [msgs, setMsgs] = useState({});
  const [texto, setTexto] = useState('');
  const [citados, setCitados] = useState([]);
  const [erro, setErro] = useState('');
  const [naoLidas, setNaoLidas] = useState({});
  const [painel, setPainel] = useState(null); // regras | avisos | nova | convidar | membros
  const [regrasOk, setRegrasOk] = useState(equipe || !regras?.texto?.trim() || aceitas >= (regras?.versao || 0));
  const [prefs, setPrefs] = useState({ ...PADRAO, ...(prefsIniciais || {}) });
  const [verLado, setVerLado] = useState(false); // celular: lista de salas
  const lista = useRef(null); const colado = useRef(true); const alvoRef = useRef(alvo); alvoRef.current = alvo;
  const conversasRef = useRef([]); conversasRef.current = conversas;
  const painelRef = useRef(null), ladoRef = useRef(null), botaoLado = useRef(null);
  useFora(!!painel, () => setPainel(null), painelRef, { blur: false });
  useFora(verLado, () => setVerLado(false), ladoRef, botaoLado);
  const k = chaveDe(alvo);
  const conv = alvo.conversa ? conversas.find((c) => c.id === alvo.conversa) : null;

  // altura: do topo da página até o fim da janela
  useEffect(() => {
    const ajustar = () => { const t = document.querySelector('.topbar'); document.documentElement.style.setProperty('--topo', (t?.offsetHeight || 60) + 'px'); };
    ajustar(); window.addEventListener('resize', ajustar); return () => window.removeEventListener('resize', ajustar);
  }, []);
  // onde estou (lista de on-line e avisos: quem está olhando a sala não recebe aviso)
  useEffect(() => { window.__dkLocal = { path: '/chat', texto: alvo.conversa ? 'no Chat · conversa ' + alvo.conversa : 'no Chat · ' + alvo.sala }; }, [alvo]);

  const carregarConversas = useCallback(async () => {
    if (!sb) return;
    const { data } = await sb.from('chat_conversas').select('id, titulo, criado_em, chat_participantes(perfil)').order('criado_em', { ascending: false });
    setConversas((data || []).map((c) => ({ id: c.id, titulo: c.titulo, membros: (c.chat_participantes || []).map((p) => p.perfil) })));
  }, [sb]);
  const carregar = useCallback(async (a) => {
    if (!sb) return;
    let q = sb.from('chat_mensagens').select('*').order('id', { ascending: false }).limit(200);
    q = a.conversa ? q.eq('conversa', a.conversa) : q.eq('sala', a.sala);
    const { data, error } = await q;
    if (error) { setErro(/chat_mensagens|conversa/.test(error.message) ? 'O chat ainda não foi atualizado (falta rodar o chat-2.sql).' : error.message); return; }
    setMsgs((m) => ({ ...m, [chaveDe(a)]: (data || []).reverse() }));
  }, [sb]);
  // quantas mensagens novas em cada sala/conversa desde a última visita
  const contar = useCallback(async (alvos) => {
    if (!sb) return;
    const out = {};
    await Promise.all(alvos.map(async (a) => {
      let q = sb.from('chat_mensagens').select('id', { count: 'exact', head: true }).gt('id', lerVisto(chaveDe(a))).neq('autor', eu).eq('apagada', false);
      q = a.conversa ? q.eq('conversa', a.conversa) : q.eq('sala', a.sala);
      const { count } = await q; out[chaveDe(a)] = count || 0;
    }));
    out[chaveDe(alvoRef.current)] = 0;
    setNaoLidas((n) => ({ ...n, ...out }));
  }, [sb, eu]);
  useEffect(() => { carregarConversas(); }, [carregarConversas]);
  useEffect(() => { contar([...salas.map((s) => ({ sala: s })), ...conversas.map((c) => ({ conversa: c.id }))]); }, [conversas.length]); // eslint-disable-line
  useEffect(() => { if (!msgs[k]) carregar(alvo); colado.current = true; setNaoLidas((n) => ({ ...n, [k]: 0 })); setCitados([]); setVerLado(false); }, [k]); // eslint-disable-line
  useEffect(() => {
    if (!sb) return;
    const c = sb.channel('chat-app')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_mensagens' }, ({ new: n }) => {
        if (!n?.id) return;
        const kk = n.conversa ? 'c' + n.conversa : 's' + n.sala;
        setMsgs((m) => { const l = m[kk]; if (!l) return m; const i = l.findIndex((x) => x.id === n.id); return { ...m, [kk]: i >= 0 ? l.map((x) => (x.id === n.id ? n : x)) : [...l, n] }; });
        if (kk !== chaveDe(alvoRef.current) && n.autor !== eu && !n.apagada) setNaoLidas((x) => ({ ...x, [kk]: (x[kk] || 0) + 1 }));
        if (n.conversa && !conversasRef.current.some((cv) => cv.id === n.conversa)) carregarConversas();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_participantes' }, () => carregarConversas())
      .subscribe();
    return () => sb.removeChannel(c);
  }, [sb, eu, carregarConversas]);
  const atual = msgs[k] || [];
  useEffect(() => { const el = lista.current; if (el && colado.current) el.scrollTop = el.scrollHeight; if (atual.length) gravarVisto(k, atual[atual.length - 1].id); }, [atual.length, k]); // eslint-disable-line
  useEffect(() => { // link de aviso: #m-123
    if (!atual.length || !location.hash.startsWith('#m-')) return;
    const el = document.getElementById(location.hash.slice(1));
    if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('cg-destaque'); history.replaceState(null, '', location.pathname + location.search); }
  }, [atual.length]);

  const nomeConversa = (c) => c.titulo || c.membros.filter((x) => x !== eu).map((x) => membros[x]?.nome || 'Membro').join(', ') || 'Só você';
  const quemPodeCitar = useMemo(() => {
    const ids = alvo.conversa ? (conv?.membros || []) : Object.keys(membros).filter((id) => {
      const p = membros[id];
      return alvo.sala === 'publico' || (alvo.sala === 'editores' ? ['narrador', 'editor'].includes(p.cargo) : ['narrador', 'editor'].includes(p.cargo) || p.protagonistas?.length);
    });
    const l = ids.filter((id) => id !== eu && membros[id]).map((id) => ({ id, nome: membros[id].nome, sub: rotulosCargo(membros[id]).join(' · ') })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    return equipe && !alvo.conversa ? [{ id: 'todos', nome: 'todos', sub: 'avisa todos da sala' }, ...l] : l;
  }, [alvo, conv, membros, eu, equipe]);

  const enviar = async (imagem = null) => {
    setErro('');
    const ments = citados.filter((id) => id !== 'todos' && texto.includes('@' + (membros[id]?.nome || '\u0000')));
    const { error } = await sb.rpc('enviar_chat', { p_sala: alvo.conversa ? 'privado' : alvo.sala, p_texto: texto, p_imagem: imagem, p_conversa: alvo.conversa || null, p_mencoes: ments, p_todos: citados.includes('todos') && texto.includes('@todos') });
    if (error) { setErro(error.message); if (/regras/.test(error.message)) setRegrasOk(false); return false; }
    setTexto(''); setCitados([]); colado.current = true; return true;
  };
  const comImagem = async (f) => {
    try { const caminho = await enviarImagem(f, alvo.conversa ? `privado/${alvo.conversa}/${eu}` : `${alvo.sala}/${eu}`); await enviar(caminho); } catch (e) { setErro(e.message); }
  };
  const apagar = async (m) => {
    if (!confirm('Apagar esta mensagem?')) return;
    const { data, error } = await sb.rpc('apagar_chat', { p_id: m.id });
    if (error) { setErro(error.message); return; }
    if (data) sb.storage.from('chat').remove([data]);
  };
  const abrirConversa = async (ids, titulo) => {
    const { data, error } = await sb.rpc('abrir_conversa', { p_membros: ids, p_titulo: titulo || null });
    if (error) { setErro(error.message); return; }
    await carregarConversas(); setAlvo({ conversa: data }); setPainel(null);
  };
  const convidar = async (ids) => {
    const { error } = await sb.rpc('convidar_conversa', { p_conversa: alvo.conversa, p_membros: ids });
    if (error) setErro(error.message); else { await carregarConversas(); setPainel(null); }
  };
  const sair = async () => {
    if (!confirm('Sair desta conversa? Você deixa de ver as mensagens dela.')) return;
    await sb.rpc('sair_conversa', { p_conversa: alvo.conversa }); setAlvo({ sala: salas[0] }); carregarConversas();
  };

  // texto com as menções (@nome) destacadas
  const corpo = (m) => {
    const nomes = [...(m.mencoes || []).map((id) => membros[id]?.nome).filter(Boolean), ...(m.todos ? ['todos'] : [])];
    const re = nomes.length ? new RegExp('(' + nomes.map((n) => '@' + esc(n)).join('|') + ')') : null;
    return paragrafos(m.texto).map((linha, i) => (
      <p key={i} className="msg-p">{trechos(linha).map((r, j) => {
        const partes = re ? r.t.split(re) : [r.t];
        const el = partes.map((p, x) => (re && x % 2 === 1 ? <span key={x} className="mencao">{p}</span> : <span key={x}>{p}</span>));
        return r.b ? <b key={j}>{el}</b> : r.i ? <i key={j}>{el}</i> : <span key={j}>{el}</span>;
      })}</p>
    ));
  };

  const titulo = alvo.conversa ? (conv ? nomeConversa(conv) : 'Conversa') : SALAS[alvo.sala]?.[1];
  const total = Object.entries(naoLidas).filter(([x]) => x !== k).reduce((a, [, n]) => a + n, 0);
  return (
    <div className="chat-app">
      <aside ref={ladoRef} className={`chat-lado ${verLado ? 'mostrar' : ''}`} aria-label="Salas e conversas">
        <div className="chat-lado-tit">Salas</div>
        {salas.map((s) => (
          <button key={s} className={`chat-item ${k === 's' + s ? 'on' : ''}`} onClick={() => setAlvo({ sala: s })}>
            <span>{SALAS[s][0]} {SALAS[s][1]}</span>{naoLidas['s' + s] > 0 && <span className="contador">{naoLidas['s' + s] > 99 ? '99+' : naoLidas['s' + s]}</span>}
          </button>
        ))}
        <div className="chat-lado-tit row" style={{ justifyContent: 'space-between' }}>Conversas privadas <button className="btn btn-ico" style={{ width: 26, height: 26 }} title="Nova conversa" aria-label="Nova conversa" onClick={() => setPainel('nova')}>＋</button></div>
        {!conversas.length && <p className="small muted" style={{ padding: '0 10px', margin: 0 }}>Nenhuma ainda. Toque em ＋ para chamar alguém.</p>}
        {conversas.map((c) => (
          <button key={c.id} className={`chat-item ${k === 'c' + c.id ? 'on' : ''}`} onClick={() => setAlvo({ conversa: c.id })}>
            <span className="chat-conv-nome">{c.membros.length > 2 ? '👥' : '💬'} {nomeConversa(c)}</span>{naoLidas['c' + c.id] > 0 && <span className="contador">{naoLidas['c' + c.id]}</span>}
          </button>
        ))}
        <div style={{ flex: 1 }} />
        <button className="chat-item" onClick={() => setPainel('regras')}>📜 Regras do Chat</button>
        <button className="chat-item" onClick={() => setPainel('avisos')}>🔔 Avisos do Chat</button>
      </aside>

      <main className="chat-main">
        <header className="chat-cab">
          <button ref={botaoLado} className="btn btn-ico so-estreito" onClick={() => setVerLado(!verLado)} aria-label="Salas e conversas">☰{total > 0 && <span className="contador">{total}</span>}</button>
          <div style={{ minWidth: 0, flex: 1 }}>
            <b className="chat-tit">{alvo.conversa ? '' : SALAS[alvo.sala]?.[0] + ' '}{titulo}</b>
            <div className="small muted chat-sub">{alvo.conversa ? `${conv?.membros.length || 0} pessoas · só elas veem esta conversa` : SALAS[alvo.sala]?.[2]}</div>
          </div>
          {alvo.conversa && <>
            <button className="btn" onClick={() => setPainel('membros')} title="Quem está na conversa">👥</button>
            <button className="btn" onClick={() => setPainel('convidar')}>＋ Chamar</button>
            <button className="btn" onClick={sair}>Sair</button>
          </>}
        </header>
        <div className="chat-lista" ref={lista} onScroll={() => { const el = lista.current; colado.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; }}>
          {!msgs[k] && !erro && <p className="small muted">Carregando…</p>}
          {msgs[k] && !atual.length && <p className="small muted" style={{ textAlign: 'center', marginTop: 30 }}>Nenhuma mensagem ainda. Diga oi! 👋</p>}
          {atual.map((m, i) => {
            const p = membros[m.autor]; const ant = atual[i - 1];
            const junto = ant && ant.autor === m.autor && !ant.apagada && new Date(m.criada_em) - new Date(ant.criada_em) < 5 * 60e3;
            const pramim = m.todos || (m.mencoes || []).includes(eu);
            return (
              <div key={m.id} id={`m-${m.id}`} className={`cg-msg ${junto ? 'junto' : ''} ${pramim ? 'pra-mim' : ''}`}>
                {!junto ? <Avatar perfil={p || { nome: '?' }} /> : <span className="cg-esp" title={hora(m.criada_em)} />}
                <div style={{ minWidth: 0, flex: 1 }}>
                  {!junto && <div className="small"><Link className="com-nome" href={`/membros/${m.autor}`}>{p?.nome || 'Membro'}</Link>{rotulosCargo(p).filter((r) => r !== 'Leitor').map((r) => <span key={r} className="tag cargo">{r}</span>)} <span className="muted">{hora(m.criada_em)}</span></div>}
                  {m.apagada ? <span className="small muted">mensagem apagada</span> : <>
                    {m.texto && <div className="cg-texto">{corpo(m)}</div>}
                    {m.imagem && <ImagemChat caminho={m.imagem} />}
                  </>}
                </div>
                {!m.apagada && (
                  <span className="cg-acoes">
                    {m.autor !== eu && <BotaoDenunciar tipo="chat" alvo={m.id} rotulo="🚩" className="btn btn-ico" />}
                    {(m.autor === eu || equipe) && <button className="btn btn-ico" title="Apagar" aria-label="Apagar mensagem" onClick={() => apagar(m)}>🗑</button>}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        {erro && <div className="msg erro" style={{ margin: '0 12px 6px' }}>{erro} <button className="link-btn" onClick={() => setErro('')}>ok</button></div>}
        <div className="chat-envio-geral">
          {!alvo.conversa && !regrasOk ? (
            <div className="regras-aviso">
              <span>📜 Antes de escrever aqui, leia as regras do Chat.</span>
              <button className="btn primary" onClick={() => setPainel('regras')}>Ler as regras</button>
            </div>
          ) : (
            <Compositor valor={texto} setValor={setTexto} onEnviar={() => enviar()} enterEnvia maxLinhas={6} placeholder={`Mensagem em ${titulo}… (@ para citar)`} onImagem={comImagem}
              mencionaveis={quemPodeCitar} onMencionar={(id) => setCitados((c) => [...new Set([...c, id])])} />
          )}
        </div>
      </main>

      {painel && (
        <div className="chat-modal-fundo">
          <div className="chat-modal card" ref={painelRef} role="dialog">
            {painel === 'regras' && <Regras regras={regras} narrador={narrador} precisaAceitar={!regrasOk} onAceitar={async () => { await aceitarRegras(regras.versao); setRegrasOk(true); setPainel(null); }} onFechar={() => setPainel(null)} />}
            {painel === 'avisos' && (
              <div style={{ display: 'grid', gap: 10 }}>
                <b>🔔 Avisos do Chat</b>
                {[...salas.map((s) => [s, SALAS[s][0] + ' ' + SALAS[s][1]]), ['privado', '💬 Conversas privadas']].map(([s, t]) => (
                  <label key={s} className="row" style={{ justifyContent: 'space-between' }}><span>{t}</span>
                    <select value={prefs[s]} onChange={(e) => setPrefs({ ...prefs, [s]: e.target.value })}>{PREFS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
                ))}
                <p className="small muted" style={{ margin: 0 }}>"Só quando me citam" avisa quando alguém escreve @{membros[eu]?.nome || 'seu nome'} (ou @todos). Quem está com a sala aberta não recebe aviso.</p>
                <div className="row"><button className="btn primary" onClick={async () => { const r = await salvarAvisosChat(prefs); if (r.erro) setErro(r.erro); setPainel(null); }}>Salvar</button><button className="btn" onClick={() => setPainel(null)}>Cancelar</button></div>
              </div>
            )}
            {painel === 'nova' && <EscolherMembros titulo="Nova conversa privada" membros={membros} eu={eu} comTitulo onConfirmar={abrirConversa} onCancelar={() => setPainel(null)} />}
            {painel === 'convidar' && conv && <EscolherMembros titulo="Chamar para a conversa" membros={membros} eu={eu} excluir={conv.membros} onConfirmar={(ids) => convidar(ids)} onCancelar={() => setPainel(null)} />}
            {painel === 'membros' && conv && (
              <div style={{ display: 'grid', gap: 8 }}>
                <b>Nesta conversa</b>
                {conv.membros.map((id) => <Link key={id} href={`/membros/${id}`} className="row" style={{ gap: 8 }}><Avatar perfil={membros[id] || { nome: '?' }} /> {membros[id]?.nome || 'Membro'}{id === eu && <span className="small muted">(você)</span>}</Link>)}
                <button className="btn" onClick={() => setPainel(null)}>Fechar</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Regras({ regras, narrador, precisaAceitar, onAceitar, onFechar }) {
  const [editando, setEditando] = useState(false);
  const [txt, setTxt] = useState(regras?.texto || '');
  const [msg, setMsg] = useState('');
  const salvar = async () => {
    const { error } = await clienteNavegador().rpc('salvar_regras', { p_texto: txt });
    setMsg(error ? error.message : 'Regras salvas. Todos vão precisar aceitar a versão nova antes de escrever.');
    if (!error) { regras.texto = txt; regras.versao = (regras.versao || 0) + 1; setEditando(false); }
  };
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <b>📜 Regras do Chat</b>
      {editando ? <textarea className="input" rows={10} value={txt} onChange={(e) => setTxt(e.target.value)} placeholder={'1. Respeite todos os membros.\n2. Spoilers só com aviso.\n…'} />
        : regras?.texto?.trim() ? <div className="regras-texto">{regras.texto}</div> : <p className="small muted">Ainda não há regras.</p>}
      {msg && <div className="msg ok">{msg}</div>}
      <div className="row" style={{ gap: 6 }}>
        {precisaAceitar && !editando && <button className="btn primary" onClick={onAceitar}>Li e aceito as regras</button>}
        {narrador && (editando ? <button className="btn primary" onClick={salvar}>Salvar regras</button> : <button className="btn" onClick={() => setEditando(true)}>Editar regras</button>)}
        <button className="btn" onClick={onFechar}>Fechar</button>
      </div>
    </div>
  );
}
