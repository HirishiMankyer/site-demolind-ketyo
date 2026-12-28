'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clienteNavegador } from '../lib/supabase/browser';
import { enviarImagem } from '../lib/imagens';
import Avatar from './Avatar';
import ImagemChat from './ImagemChat';
import Compositor from './sessao/Compositor';
import Texto from './sessao/Texto';
import { rotulosCargo } from '../lib/cargos';

const SALAS = [['publico', '🌐 Público', 'Aberto a todos os membros.'], ['protagonistas', '⚔️ Protagonistas', 'Só protagonistas, editores e o Narrador.'], ['editores', '🛡 Editores', 'Só os editores e o Narrador.']];
const hora = (d) => {
  const x = new Date(d), hoje = new Date().toDateString() === x.toDateString();
  return x.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', ...(hoje ? {} : { day: '2-digit', month: '2-digit' }), hour: '2-digit', minute: '2-digit' });
};

export default function ChatSalas({ salas, eu, equipe, membros }) {
  const permitidas = SALAS.filter(([k]) => salas.includes(k));
  const [sala, setSala] = useState(permitidas[0]?.[0]);
  const [msgs, setMsgs] = useState({});
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState('');
  const [novas, setNovas] = useState({});
  const lista = useRef(null); const colado = useRef(true);
  const sb = useMemo(() => clienteNavegador(), []);
  const salaRef = useRef(sala); salaRef.current = sala;

  const carregar = useCallback(async (s) => {
    const { data, error } = await sb.from('chat_mensagens').select('*').eq('sala', s).order('id', { ascending: false }).limit(200);
    if (error) { setErro(/chat_mensagens/.test(error.message) ? 'A aba Chat ainda não foi ativada (falta rodar o chat.sql).' : error.message); return; }
    setMsgs((m) => ({ ...m, [s]: (data || []).reverse() }));
  }, [sb]);
  useEffect(() => { if (sala && !msgs[sala]) carregar(sala); setNovas((n) => ({ ...n, [sala]: 0 })); colado.current = true; }, [sala]); // eslint-disable-line
  useEffect(() => {
    if (!sb) return;
    const c = sb.channel('chat-salas').on('postgres_changes', { event: '*', schema: 'public', table: 'chat_mensagens' }, ({ new: n }) => {
      if (!n?.id) return;
      setMsgs((m) => { const l = m[n.sala]; if (!l) return m; const i = l.findIndex((x) => x.id === n.id); const nl = i >= 0 ? l.map((x) => (x.id === n.id ? n : x)) : [...l, n]; return { ...m, [n.sala]: nl }; });
      if (n.sala !== salaRef.current && n.autor !== eu) setNovas((x) => ({ ...x, [n.sala]: (x[n.sala] || 0) + 1 }));
    }).subscribe();
    return () => sb.removeChannel(c);
  }, [sb, eu]);
  const atual = msgs[sala] || [];
  useEffect(() => { const el = lista.current; if (el && colado.current) el.scrollTop = el.scrollHeight; }, [atual.length, sala]);

  const enviar = async (imagem = null) => {
    setErro('');
    const { error } = await sb.rpc('enviar_chat', { p_sala: sala, p_texto: texto, p_imagem: imagem });
    if (error) { setErro(error.message); return false; }
    setTexto(''); colado.current = true; return true;
  };
  const comImagem = async (f) => {
    try { const caminho = await enviarImagem(f, `${sala}/${eu}`); await enviar(caminho); } catch (e) { setErro(e.message); }
  };
  const apagar = async (m) => {
    if (!confirm('Apagar esta mensagem?')) return;
    const { data, error } = await sb.rpc('apagar_chat', { p_id: m.id });
    if (error) { setErro(error.message); return; }
    if (data) sb.storage.from('chat').remove([data]);
  };
  if (!permitidas.length) return <div className="card small muted">Entre na sua conta para usar o chat.</div>;
  const info = SALAS.find(([k]) => k === sala);
  return (
    <div className="chat-geral">
      <div className="chat-salas" role="tablist">
        {permitidas.map(([k, t]) => <button key={k} role="tab" className="btn" aria-pressed={sala === k} onClick={() => setSala(k)}>{t}{novas[k] > 0 && <span className="contador">{novas[k]}</span>}</button>)}
      </div>
      <p className="small muted" style={{ margin: '0 0 8px' }}>{info?.[2]}</p>
      <div className="chat-geral-lista" ref={lista} onScroll={() => { const el = lista.current; colado.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; }}>
        {!msgs[sala] && !erro && <p className="small muted">Carregando…</p>}
        {msgs[sala] && !atual.length && <p className="small muted">Nenhuma mensagem ainda. Diga oi! 👋</p>}
        {atual.map((m, i) => {
          const p = membros[m.autor]; const junto = i > 0 && atual[i - 1].autor === m.autor && new Date(m.criada_em) - new Date(atual[i - 1].criada_em) < 5 * 60e3;
          return (
            <div key={m.id} className={`cg-msg ${junto ? 'junto' : ''} ${m.autor === eu ? 'minha' : ''}`}>
              {!junto ? <Avatar perfil={p || { nome: '?' }} /> : <span className="cg-esp" />}
              <div style={{ minWidth: 0, flex: 1 }}>
                {!junto && <div className="small"><Link className="com-nome" href={`/membros/${m.autor}`}>{p?.nome || 'Membro'}</Link>{rotulosCargo(p).filter((r) => r !== 'Leitor').map((r) => <span key={r} className="tag cargo">{r}</span>)} <span className="muted">{hora(m.criada_em)}</span></div>}
                {m.apagada ? <span className="small muted">mensagem apagada</span> : <>
                  {m.texto && <div className="cg-texto"><Texto texto={m.texto} semLinks /></div>}
                  {m.imagem && <ImagemChat caminho={m.imagem} />}
                </>}
              </div>
              {!m.apagada && (m.autor === eu || equipe) && <button className="aviso-x cg-x" title="Apagar" aria-label="Apagar mensagem" onClick={() => apagar(m)}>✕</button>}
            </div>
          );
        })}
      </div>
      {erro && <div className="msg erro">{erro} <button className="link-btn" onClick={() => setErro('')}>ok</button></div>}
      <Compositor valor={texto} setValor={setTexto} onEnviar={() => enviar()} enterEnvia maxLinhas={6} placeholder={`Mensagem em ${info?.[1].replace(/^\S+\s/, '')}…`} onImagem={comImagem} />
    </div>
  );
}
