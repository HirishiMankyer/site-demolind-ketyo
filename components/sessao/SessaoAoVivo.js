'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clienteNavegador } from '../../lib/supabase/browser';
import { montarLinker } from '../../lib/fmt';
import Texto from './Texto';
import Editor from './Editor';
import Avatar from '../Avatar';

const hora = (d) => new Date(d).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const SC_OPCOES = [[0, 'Fechar agora'], [30, '30 minutos'], [60, '1 hora'], [180, '3 horas'], [1440, '1 dia'], [10080, '7 dias']];

export default function SessaoAoVivo({ capInicial, msgsIniciais, viewer, membros, termos, ocultas, recentes, jogadoresDisp }) {
  const [cap, setCap] = useState(capInicial);
  const [msgs, setMsgs] = useState(msgsIniciais);
  const [aba, setAba] = useState('cena');           // celular: cena | chats | capitulos
  const [chat, setChat] = useState('sc');
  const [texto, setTexto] = useState('');
  const [textoChat, setTextoChat] = useState('');
  const [personagem, setPersonagem] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [agora, setAgora] = useState(() => Date.now());
  const [painel, setPainel] = useState(null);       // encerrar | protagonistas
  const [conversa, setConversa] = useState('');
  const lista = useRef(null);
  const colado = useRef(true);
  const sb = clienteNavegador();

  const linker = useMemo(() => montarLinker(termos), [termos]);
  const setOcultas = useMemo(() => new Set(ocultas || []), [ocultas]);
  const jogadores = useMemo(() => [...new Set((cap.protagonistas || []).map((p) => p.perfil))], [cap.protagonistas]);
  const souNarrador = viewer?.cargo === 'narrador';
  const souEquipe = souNarrador || viewer?.cargo === 'editor';
  const souJogador = !!viewer && jogadores.includes(viewer.id);
  const grupo = jogadores.length > 1;
  const meusPers = (cap.protagonistas || []).filter((p) => p.perfil === viewer?.id).map((p) => p.nome);
  const encerrado = cap.estado === 'encerrado';
  const podeVerSP = encerrado || souEquipe || souJogador;

  // ---------- dados em tempo real ----------
  const juntar = useCallback((novas) => setMsgs((atual) => {
    const m = new Map(atual.map((x) => [x.id, x]));
    for (const n of novas) m.set(n.id, { ...m.get(n.id), ...n });
    return [...m.values()].sort((a, b) => a.id - b.id);
  }), []);
  const ultimoId = useRef(0);
  const ultimaBusca = useRef(new Date().toISOString());
  useEffect(() => { ultimoId.current = msgs.reduce((a, m) => Math.max(a, m.id), 0); }, [msgs]);

  const buscar = useCallback(async () => {
    if (!sb) return;
    const desde = ultimaBusca.current; ultimaBusca.current = new Date().toISOString();
    const [{ data: novas }, { data: c }] = await Promise.all([
      sb.from('mensagens').select('*').eq('capitulo', cap.id).or(`id.gt.${ultimoId.current},alterada_em.gt.${desde}`).order('id').limit(500),
      sb.from('capitulos').select('*').eq('id', cap.id).single()
    ]);
    if (novas?.length) juntar(novas);
    if (c) setCap(c);
  }, [sb, cap.id, juntar]);

  useEffect(() => {
    if (!sb) return;
    const canal = sb.channel(`capitulo-${cap.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mensagens', filter: `capitulo=eq.${cap.id}` }, (p) => { if (p.new?.id) juntar([p.new]); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'capitulos', filter: `id=eq.${cap.id}` }, (p) => setCap((c) => ({ ...c, ...p.new })))
      .subscribe();
    const t = setInterval(buscar, 10000); // garantia, caso o tempo real caia
    return () => { sb.removeChannel(canal); clearInterval(t); };
  }, [sb, cap.id, juntar, buscar]);

  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 1000); return () => clearInterval(t); }, []);

  // rola para a última mensagem quando chegar algo novo (se a pessoa estiver no fim)
  const cena = useMemo(() => msgs.filter((m) => m.canal === 'cena' && !(m.tipo === 'marca' && m.desfeita)), [msgs]);
  useEffect(() => { const el = lista.current; if (el && colado.current) el.scrollTop = el.scrollHeight; }, [cena.length]);
  const rolou = () => { const el = lista.current; if (el) colado.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; };

  // ---------- regras visíveis (as de verdade ficam no banco) ----------
  let podeCena = false, motivo = '';
  if (!viewer) motivo = 'Entre na sua conta para comentar no SC.';
  else if (encerrado) motivo = 'Capítulo encerrado.';
  else if (cap.estado === 'pausado') motivo = 'Sessão pausada. O SP, o SC e as mensagens privadas continuam liberados.';
  else if (souNarrador) { podeCena = cap.turno === 'narrador'; if (!podeCena) motivo = grupo ? 'Vez dos jogadores. Espere o "--".' : 'Vez do jogador. Espere o "-".'; }
  else if (souJogador) { podeCena = cap.turno === 'jogadores'; if (!podeCena) motivo = 'Vez do Narrador. Espere o "-".'; }
  else motivo = 'Você está assistindo. Comente no SC.';

  const ultimaCena = [...cena].reverse().find((m) => m.tipo !== 'sistema');
  const idade = ultimaCena ? (agora - new Date(ultimaCena.criada_em)) / 1000 : 0;
  const podeDesfazer = ultimaCena?.tipo === 'marca' && !encerrado && (souNarrador || (idade <= 60 && (ultimaCena.autor === viewer?.id || (ultimaCena.marca === 'fim_grupo' && souJogador))));
  const ausente = souNarrador && cap.estado === 'ao_vivo' && cap.turno === 'jogadores' && cap.ausencia_desde
    ? { passou: Math.max(0, (agora - new Date(cap.ausencia_desde)) / 1000), limite: cap.ausencia_min * 60 } : null;

  const rpc = async (fn, args) => {
    setErro('');
    const { error } = await sb.rpc(fn, args);
    if (error) { setErro(error.message); return false; }
    buscar();
    return true;
  };
  const enviarCena = async (t) => {
    if (!t.trim() || enviando) return;
    setEnviando(true);
    const ok = await rpc('enviar_mensagem', { p_capitulo: cap.id, p_canal: 'cena', p_texto: t, p_personagem: personagem || meusPers[0] || null, p_conversa_com: null });
    if (ok && t === texto) setTexto('');
    setEnviando(false);
    colado.current = true;
  };
  const enviarChat = async () => {
    if (!textoChat.trim()) return;
    const ok = await rpc('enviar_mensagem', { p_capitulo: cap.id, p_canal: chat, p_texto: textoChat, p_personagem: null, p_conversa_com: chat === 'privada' && souNarrador ? conversa || null : null });
    if (ok) setTextoChat('');
  };

  // ---------- chats ----------
  const msgsChat = msgs.filter((m) => m.canal === chat && (chat !== 'privada' || !souNarrador || m.conversa_com === conversa));
  const conversas = souNarrador ? [...new Set(msgs.filter((m) => m.canal === 'privada').map((m) => m.conversa_com))] : [];
  useEffect(() => { if (souNarrador && !conversa && conversas.length) setConversa(conversas[conversas.length - 1]); }, [souNarrador, conversa, conversas.length]);
  const nome = (id) => membros[id]?.nome || 'Membro';

  const rotuloMarca = (m) => {
    if (m.texto) return m.texto;
    const quem = m.autor === cap.criado_por || membros[m.autor]?.cargo === 'narrador' ? 'Narrador' : (cap.protagonistas.filter((p) => p.perfil === m.autor).map((p) => p.nome).join(', ') || nome(m.autor));
    if (m.marca === 'fim_grupo') return `Turno do grupo encerrado por ${quem}`;
    return quem === 'Narrador' ? 'O Narrador encerrou a ação' : `Fim da ação de ${quem}`;
  };

  const estadoTxt = encerrado ? 'Encerrado' : cap.estado === 'pausado' ? 'Pausada' : cap.turno === 'narrador' ? 'Vez do Narrador' : grupo ? 'Vez dos jogadores' : 'Vez do jogador';

  return (
    <div className="sessao-tela">
      <nav className="sessao-abas" aria-label="Seções da sessão">
        {[['cena', 'Cena'], ['chats', 'Chats'], ['capitulos', 'Capítulos']].map(([k, t]) => <button key={k} className="btn" aria-pressed={aba === k} onClick={() => setAba(k)}>{t}</button>)}
      </nav>

      <aside className={`sessao-esq ${aba === 'capitulos' ? 'mostrar' : ''}`} aria-label="Capítulos recentes">
        {recentes.map((g) => (
          <div key={g.rpg} style={{ marginBottom: 14 }}>
            <div className="small muted" style={{ fontWeight: 600, marginBottom: 4 }}>{g.rpg}</div>
            {g.lista.map((c) => (
              <Link key={c.id} href={`/sessoes/${c.id}`} className={`cap-item ${c.id === cap.id ? 'on' : ''}`}>
                <span>Cap. {c.numero}{c.titulo ? ` · ${c.titulo}` : ''}</span>
                {c.estado !== 'encerrado' && <span className="tag cargo">{c.estado === 'pausado' ? 'pausado' : 'ao vivo'}</span>}
              </Link>
            ))}
          </div>
        ))}
        <Link className="small wl" href="/sessoes">Todas as sessões e a agenda</Link>
      </aside>

      <main className={`sessao-centro ${aba === 'cena' ? 'mostrar' : ''}`}>
        <header className="sessao-cab">
          <div style={{ minWidth: 0 }}>
            <div className="small muted">{cap.rpg}</div>
            <h1>Capítulo {cap.numero}{cap.titulo ? ` · ${cap.titulo}` : ''}</h1>
            <div className="small muted">Protagonistas: {cap.protagonistas.map((p) => p.nome).join(', ')}</div>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <span className={`estado ${encerrado ? 'fim' : cap.estado === 'pausado' ? 'pausa' : cap.turno}`}>{estadoTxt}</span>
            {souNarrador && !encerrado && (
              <>
                <button className="btn" onClick={() => rpc('pausar_capitulo', { p_capitulo: cap.id, p_pausar: cap.estado !== 'pausado' })}>{cap.estado === 'pausado' ? 'Retomar' : 'Pausar'}</button>
                <button className="btn" onClick={() => setPainel(painel === 'protagonistas' ? null : 'protagonistas')}>Protagonistas</button>
                <button className="btn danger" onClick={() => setPainel(painel === 'encerrar' ? null : 'encerrar')}>Encerrar</button>
              </>
            )}
          </div>
        </header>

        {painel === 'encerrar' && <PainelEncerrar onCancelar={() => setPainel(null)} onConfirmar={async (min) => { if (await rpc('encerrar_capitulo', { p_capitulo: cap.id, p_sc_minutos: min })) setPainel(null); }} />}
        {painel === 'protagonistas' && <PainelProtagonistas atuais={cap.protagonistas} jogadores={jogadoresDisp} onCancelar={() => setPainel(null)} onSalvar={async (lista) => { if (await rpc('ajustar_protagonistas', { p_capitulo: cap.id, p_protagonistas: lista })) setPainel(null); }} />}

        <div className="cena" ref={lista} onScroll={rolou} aria-live="polite">
          {cena.map((m) => {
            if (m.tipo === 'sistema') return <div key={m.id} className="m-sistema">{m.texto}</div>;
            if (m.tipo === 'marca') return <div key={m.id} className={`m-marca ${m.marca}`}><span>{rotuloMarca(m)}</span></div>;
            const an = m.tipo === 'an';
            return (
              <article key={m.id} className={`m ${an ? 'an' : 'ap'}`}>
                <div className="m-cab">
                  <b>{an ? 'Narrador' : m.personagem}</b>
                  {!an && <span className="muted small"> · {nome(m.autor)}</span>}
                  <span className="muted small" style={{ marginLeft: 'auto' }}>{hora(m.criada_em)}</span>
                </div>
                <div className="m-corpo"><Texto texto={m.texto} linker={linker} ocultas={setOcultas} /></div>
              </article>
            );
          })}
          {!cena.length && <p className="muted small">Nada na cena ainda.</p>}
        </div>

        {(podeDesfazer || ausente) && (
          <div className="sessao-aviso row">
            {podeDesfazer && (
              <span className="row" style={{ gap: 8 }}>
                <span className="small">{rotuloMarca(ultimaCena)}</span>
                <button className="btn" onClick={() => rpc('desfazer_marca', { p_mensagem: ultimaCena.id })}>Desfazer{!souNarrador && ` (${Math.max(0, Math.ceil(60 - idade))}s)`}</button>
              </span>
            )}
            {ausente && (
              <span className="row" style={{ gap: 8, marginLeft: 'auto' }}>
                <span className="small">Ausência: {mmss(ausente.passou)} de {cap.ausencia_min} min</span>
                <button className="btn" disabled={ausente.passou < ausente.limite} onClick={() => rpc('encerrar_por_ausencia', { p_capitulo: cap.id })}>Encerrar ações por ausência</button>
              </span>
            )}
          </div>
        )}

        {(souNarrador || souJogador) && !encerrado ? (
          <div className="sessao-envio">
            {souJogador && meusPers.length > 1 && (
              <label className="small">Como <select value={personagem || meusPers[0]} onChange={(e) => setPersonagem(e.target.value)}>{meusPers.map((n) => <option key={n}>{n}</option>)}</select></label>
            )}
            <Editor valor={texto} setValor={setTexto} onEnviar={() => enviarCena(texto)} desabilitado={!podeCena || enviando} placeholder={podeCena ? (souNarrador ? 'Escreva o A.N. (Ctrl+Enter envia)' : 'Escreva sua ação (Ctrl+Enter envia)') : motivo} />
            <div className="row">
              <button className="btn primary" disabled={!podeCena || !texto.trim() || enviando} onClick={() => enviarCena(texto)}>Enviar</button>
              <button className="btn" disabled={!podeCena || enviando} onClick={() => enviarCena('-')} title='O mesmo que enviar "-"'>Encerrar ação</button>
              {souJogador && grupo && <button className="btn" disabled={!podeCena || enviando} onClick={() => enviarCena('--')} title='O mesmo que enviar "--"'>Encerrar turno do grupo</button>}
              {!podeCena && <span className="small muted">{motivo}</span>}
            </div>
          </div>
        ) : <div className="sessao-envio small muted">{motivo}</div>}
        {erro && <div className="msg erro" style={{ margin: '0 0 10px' }}>{erro}</div>}
      </main>

      <aside className={`sessao-dir ${aba === 'chats' ? 'mostrar' : ''}`} aria-label="Chats">
        <div className="row" style={{ gap: 6, marginBottom: 8 }}>
          <button className="btn" aria-pressed={chat === 'sc'} onClick={() => setChat('sc')}>SC</button>
          {podeVerSP && <button className="btn" aria-pressed={chat === 'sp'} onClick={() => setChat('sp')}>SP</button>}
          {viewer && !encerrado && <button className="btn" aria-pressed={chat === 'privada'} onClick={() => setChat('privada')}>{souNarrador ? 'Privadas' : 'Narrador'}</button>}
        </div>
        <div className="small muted" style={{ marginBottom: 8 }}>
          {chat === 'sc' && 'Chat do Capítulo: aberto a todos.'}
          {chat === 'sp' && 'Só os protagonistas presentes, o Narrador e os editores escrevem aqui. Fica visível a todos depois do capítulo.'}
          {chat === 'privada' && (souNarrador ? 'Conversas privadas com os membros.' : 'Só você e o Narrador veem.')}
        </div>
        {chat === 'privada' && souNarrador && (
          <select className="input" value={conversa} onChange={(e) => setConversa(e.target.value)} style={{ marginBottom: 8 }}>
            <option value="">Escolha a conversa…</option>
            {[...new Set([...conversas, ...jogadores])].map((id) => <option key={id} value={id}>{nome(id)}</option>)}
          </select>
        )}
        <div className="chat-lista">
          {msgsChat.map((m) => (
            <div key={m.id} className="chat-m">
              <Avatar perfil={membros[m.autor]} />
              <div style={{ minWidth: 0 }}>
                <div className="small"><b>{nome(m.autor)}</b> <span className="muted">{hora(m.criada_em)}</span></div>
                <Texto texto={m.texto} linker={linker} ocultas={setOcultas} />
              </div>
            </div>
          ))}
          {!msgsChat.length && <p className="small muted">Nenhuma mensagem.</p>}
        </div>
        {viewer && (chat === 'sc' ? !(encerrado && cap.sc_fecha_em && new Date(cap.sc_fecha_em) < new Date(agora)) : chat === 'sp' ? !encerrado && (souJogador || souEquipe) : !encerrado && (!souNarrador || conversa)) ? (
          <div className="chat-envio">
            <Editor valor={textoChat} setValor={setTextoChat} onEnviar={enviarChat} linhas={2} enterEnvia placeholder="Mensagem (Enter envia, Shift+Enter quebra a linha)" />
            <button className="btn primary" disabled={!textoChat.trim()} onClick={enviarChat}>Enviar</button>
          </div>
        ) : <p className="small muted">{!viewer ? 'Entre na sua conta para comentar.' : chat === 'sc' ? 'O SC deste capítulo foi fechado.' : chat === 'sp' ? (encerrado ? 'O SP fechou com o capítulo.' : 'Só protagonistas, Narrador e editores escrevem aqui.') : 'Escolha a conversa.'}</p>}
      </aside>
    </div>
  );
}

function PainelEncerrar({ onCancelar, onConfirmar }) {
  const [min, setMin] = useState(60);
  return (
    <div className="card painel-sessao">
      <b>Encerrar o capítulo?</b>
      <p className="small" style={{ margin: '6px 0 10px' }}>Ninguém mais envia A.N. ou A.P. O SP fecha. Por quanto tempo o SC continua aberto para comentários?</p>
      <div className="row">
        <select className="input" style={{ width: 200 }} value={min} onChange={(e) => setMin(Number(e.target.value))}>{SC_OPCOES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        <button className="btn danger" onClick={() => onConfirmar(min)}>Encerrar capítulo</button>
        <button className="btn" onClick={onCancelar}>Voltar</button>
      </div>
    </div>
  );
}

function PainelProtagonistas({ atuais, jogadores, onCancelar, onSalvar }) {
  const chave = (p) => `${p.perfil}|${p.nome}`;
  const [sel, setSel] = useState(() => new Set(atuais.map(chave)));
  const todos = jogadores.flatMap((j) => j.protagonistas.map((n) => ({ perfil: j.perfil, nome: n, jogador: j.nome })));
  return (
    <div className="card painel-sessao">
      <b>Protagonistas desta sessão</b>
      <p className="small muted" style={{ margin: '4px 0 8px' }}>A entrada e a saída ficam registradas no capítulo.</p>
      <div style={{ display: 'grid', gap: 6 }}>
        {todos.map((p) => (
          <label key={chave(p)} className="check small"><input type="checkbox" checked={sel.has(chave(p))} onChange={(e) => { const n = new Set(sel); e.target.checked ? n.add(chave(p)) : n.delete(chave(p)); setSel(n); }} /> {p.nome} <span className="muted">({p.jogador})</span></label>
        ))}
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn primary" disabled={!sel.size} onClick={() => onSalvar(todos.filter((p) => sel.has(chave(p))).map(({ perfil, nome }) => ({ perfil, nome })))}>Salvar</button>
        <button className="btn" onClick={onCancelar}>Voltar</button>
      </div>
    </div>
  );
}
