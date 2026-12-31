'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { clienteNavegador } from '../../lib/supabase/browser';
import { enviarImagem } from '../../lib/imagens';
import { useFora } from '../../lib/useFora';
import { rotulosCargo } from '../../lib/cargos';
import { trechos, paragrafos } from '../../lib/fmt';
import { aceitarRegras, salvarAvisosChat } from '../../app/acoes/avisos';
import { barradoPeloFiltro } from '../../lib/filtro';
import Avatar from '../Avatar';
import ImagemChat from '../ImagemChat';
import Compositor from '../sessao/Compositor';
import BotaoDenunciar from '../BotaoDenunciar';
import EscolherMembros from './EscolherMembros';
import { fmtContagem } from '../../lib/contagem';
import AvisoApagada from '../AvisoApagada';
import SeloEditada, { CampoMotivo } from '../SeloEditada';
import Editor from '../sessao/Editor';
import { prepararRecuo } from '../../lib/campoTexto';
import { useDispensadas } from '../../lib/dispensadas';
import { ultimoVisivel, pertoDoFim, salvarPosicao, restaurarPosicao } from '../../lib/rolagem';
import BotaoFim from '../BotaoFim';
import { marcarLidasDoLink } from '../../app/acoes/avisos';
import { Marcado } from '../BuscaTextos';
import { trechoBusca, padraoIlike, contem } from '../../lib/textoBusca';

const SALAS = { publico: ['🌐', 'Público', 'Aberto a todos os membros.'], protagonistas: ['⚔️', 'Protagonistas', 'Só protagonistas, editores e o Narrador.'], editores: ['🛡', 'Editores', 'Só os editores e o Narrador.'] };
const PREFS = [['todas', 'Todas as mensagens'], ['mencoes', 'Só quando me citam'], ['nada', 'Nada']];
const RAPIDOS = ['👍', '❤️', '😂', '😮', '😢', '🔥', '🎲', '✨'];
const LENTOS = [[0, 'Desligado'], [5, '5 s'], [10, '10 s'], [30, '30 s'], [60, '1 min'], [300, '5 min'], [900, '15 min']];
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
  const [reacoes, setReacoes] = useState({}); // id da mensagem -> [{perfil, emoji}]
  const [respondendo, setRespondendo] = useState(null);
  const [editando, setEditando] = useState(null); // { id, texto }
  const [reagindo, setReagindo] = useState(null); // id da mensagem com o seletor aberto
  const [fixadas, setFixadas] = useState([]);
  const [lento, setLento] = useState({});
  const [liberaEm, setLiberaEm] = useState({});
  const [agora, setAgora] = useState(Date.now());
  const [digitando, setDigitando] = useState({}); // chave -> { perfil: instante }
  const canalDig = useRef(null); const ultimoDig = useRef(0);
  const reagirRef = useRef(null);
  const [tocada, setTocada] = useState(null); // celular: mensagem tocada mostra as ações
  useFora(reagindo != null, () => setReagindo(null), reagirRef);
  const lista = useRef(null); const colado = useRef(true); const alvoRef = useRef(alvo); alvoRef.current = alvo;
  const conversasRef = useRef([]); conversasRef.current = conversas;
  const msgsRef = useRef({}); msgsRef.current = msgs; const ultMarcado = useRef({});
  const [posLida, setPosLida] = useState({});
  // tamanho do texto do Chat (50% a 180%), guardado no navegador
  const [zoom, setZoom] = useState(1);
  useEffect(() => { try { const z = Number(localStorage.getItem('dk-zoom-chat')); if (z >= 0.5 && z <= 1.8) setZoom(z); } catch {} }, []);
  const mudarZoom = (d) => setZoom((z) => { const n = d === 0 ? 1 : Math.min(1.8, Math.max(0.5, Math.round((z + d) * 10) / 10)); try { localStorage.setItem('dk-zoom-chat', String(n)); } catch {} return n; });
  const [verVistos, setVerVistos] = useState(null);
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
    const idsM = (data || []).map((x) => x.id);
    if (idsM.length) {
      const { data: rs } = await sb.from('chat_reacoes').select('mensagem, perfil, emoji').in('mensagem', idsM);
      if (rs) setReacoes((r) => { const n = { ...r }; idsM.forEach((id) => { n[id] = []; }); rs.forEach((x) => n[x.mensagem].push(x)); return n; });
    }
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
  // contagem guardada no banco (vale em todos os aparelhos); se o banco ainda não tiver, usa a do navegador
  const contarServidor = useCallback(async (alvos) => {
    if (!sb) return;
    const { data, error } = await sb.rpc('chat_nao_lidas');
    if (error) { contar(alvos); return; }
    const out = Object.fromEntries((data || []).map((x) => [x.chave, x.n]));
    out[chaveDe(alvoRef.current)] = 0;
    setNaoLidas(out);
  }, [sb, contar]);
  useEffect(() => { carregarConversas(); }, [carregarConversas]);
  useEffect(() => { contarServidor([...salas.map((s) => ({ sala: s })), ...conversas.map((c) => ({ conversa: c.id }))]); }, [conversas.length]); // eslint-disable-line
  useEffect(() => { if (!msgs[k]) carregar(alvo); setCitados([]); setVerLado(false); marcarLidasDoLink('/chat', alvo.conversa ? `?conversa=${alvo.conversa}` : `?sala=${alvo.sala}`); }, [k]); // eslint-disable-line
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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_reacoes' }, ({ eventType, new: n, old: o }) => {
        if (eventType === 'INSERT' && n?.mensagem) setReacoes((r) => (r[n.mensagem]?.some((x) => x.perfil === n.perfil && x.emoji === n.emoji) ? r : { ...r, [n.mensagem]: [...(r[n.mensagem] || []), n] }));
        if (eventType === 'DELETE' && o?.mensagem) setReacoes((r) => ({ ...r, [o.mensagem]: (r[o.mensagem] || []).filter((x) => !(x.perfil === o.perfil && x.emoji === o.emoji)) }));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_vistos' }, ({ new: n }) => {
        if (!n?.perfil) return;
        const kk = n.conversa ? 'c' + n.conversa : 's' + n.sala;
        setVistos((v) => { const l = v[kk]; if (!l) return v; const i = l.findIndex((x) => x.id === n.id); return { ...v, [kk]: i >= 0 ? l.map((x) => (x.id === n.id ? n : x)) : [n, ...l] }; });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_config' }, ({ new: n }) => { if (n?.sala) setLento((l) => ({ ...l, [n.sala]: n.lento })); })
      .subscribe();
    return () => sb.removeChannel(c);
  }, [sb, eu, carregarConversas]);
  useEffect(() => { if (!sb) return; sb.from('chat_config').select('sala, lento').then(({ data }) => setLento(Object.fromEntries((data || []).map((x) => [x.sala, x.lento])))); }, [sb]);
  // "está digitando…": avisos rápidos pelo canal, sem gravar nada no banco
  useEffect(() => {
    if (!sb) return;
    const c = sb.channel('chat-digitando').on('broadcast', { event: 'dig' }, ({ payload: d }) => {
      if (!d?.k || d.perfil === eu) return;
      setDigitando((x) => ({ ...x, [d.k]: { ...(x[d.k] || {}), [d.perfil]: d.parou ? 0 : Date.now() } }));
    }).subscribe();
    canalDig.current = c;
    return () => { sb.removeChannel(c); canalDig.current = null; };
  }, [sb, eu]);
  const avisarDigitando = (v) => {
    const agoraMs = Date.now();
    if (!v.trim() || agoraMs - ultimoDig.current < 2500) return;
    ultimoDig.current = agoraMs;
    canalDig.current?.send({ type: 'broadcast', event: 'dig', payload: { k, perfil: eu } });
  };
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 1000); return () => clearInterval(t); }, []);
  const lentoAqui = !alvo.conversa && !equipe ? lento[alvo.sala] || 0 : 0;
  const espera = Math.max(0, Math.ceil(((liberaEm[k] || 0) - agora) / 1000));
  const quemDigita = Object.entries(digitando[k] || {}).filter(([, t]) => agora - t < 5000).map(([id]) => membros[id]?.nome || 'Alguém');
  const atual = msgs[k] || [];
  const [dispChat, dispensarChat, ocultoChat] = useDispensadas('chat', equipe);
  const visiveis = useMemo(() => atual.filter((m) => !m.apagada || (equipe && !ocultoChat(m.id))), [atual, equipe, dispChat, ocultoChat]);
  const porId = useMemo(() => Object.fromEntries(atual.map((m) => [m.id, m])), [atual]);
  useEffect(() => { setFixadas(atual.filter((m) => m.fixada_em && !m.apagada).sort((a, b) => new Date(b.fixada_em) - new Date(a.fixada_em))); }, [atual]);
  useEffect(() => { setRespondendo(null); setEditando(null); }, [k]);
  // volta para onde parou em cada sala/conversa; mensagens novas só descem a tela se estava no fim
  const restaurado = useRef(null);
  const [longe, setLonge] = useState(false);
  useLayoutEffect(() => {
    const el = lista.current; if (!el || !msgs[k]) return;
    if (restaurado.current !== k) { restaurado.current = k; colado.current = !restaurarPosicao('chat:' + k, el); setLonge(!colado.current); }
    else if (colado.current) el.scrollTop = el.scrollHeight;
    marcarLido();
  }, [atual.length, k, !!msgs[k]]); // eslint-disable-line
  const tRol = useRef(null);
  const rolou = () => {
    const el = lista.current; if (!el) return;
    colado.current = pertoDoFim(el); setLonge(!colado.current);
    clearTimeout(tRol.current); tRol.current = setTimeout(() => { salvarPosicao('chat:' + k, el); marcarLido(); }, 300);
  };
  // "Visto por": avisa o banco até onde li (só com a aba visível)
  const marcaTimer = useRef(null);
  const marcarLido = () => {
    clearTimeout(marcaTimer.current);
    marcaTimer.current = setTimeout(async () => {
      if (!sb || document.visibilityState !== 'visible') return;
      // só conta como lido o que apareceu na tela
      const a = alvoRef.current; const ka = chaveDe(a);
      const ate = ultimoVisivel(lista.current); if (!ate) return;
      if ((ultMarcado.current[ka] || 0) >= ate) return;
      gravarVisto(ka, ate);
      const { error } = await sb.rpc('marcar_chat_lido', { p_sala: a.conversa ? 'privado' : a.sala, p_conversa: a.conversa || null, p_ate: ate });
      if (!error) { ultMarcado.current[ka] = ate; setPosLida((p) => ({ ...p, [ka]: ate })); window.dispatchEvent(new Event('dk-chat-lido')); }
    }, 800);
  };
  useEffect(() => { const f = () => { if (document.visibilityState === 'visible') marcarLido(); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []); // eslint-disable-line
  // posições de leitura de cada pessoa nesta sala
  const [vistos, setVistos] = useState({}); // chave -> [{perfil, ate, em}]
  useEffect(() => {
    if (!sb) return;
    let q = sb.from('chat_vistos').select('id, perfil, ate, em').order('ate', { ascending: false }).limit(1000);
    q = alvo.conversa ? q.eq('conversa', alvo.conversa) : q.eq('sala', alvo.sala).is('conversa', null);
    q.then(({ data, error }) => { if (!error) setVistos((v) => ({ ...v, [k]: data || [] })); });
  }, [k]); // eslint-disable-line
  const vistosAqui = vistos[k] || [];
  // mensagens de outros abaixo do que já foi visto (para o botão ⌄)
  const minhaPos = Math.max(posLida[k] || 0, ...(vistos[k] || []).filter((v) => v.perfil === eu).map((v) => v.ate), 0);
  const novasAbaixo = visiveis.filter((m) => !m.apagada && m.autor !== eu && m.id > minhaPos).length;
  const quemViu = (m) => { // [{perfil, em}] de quem viu a mensagem m (menos o autor)
    const por = {};
    vistosAqui.forEach((v) => { if (v.ate >= m.id && v.perfil !== m.autor && (!por[v.perfil] || new Date(v.em) < new Date(por[v.perfil]))) por[v.perfil] = v.em; });
    return Object.entries(por).map(([perfil, em]) => ({ perfil, em })).sort((a, b) => new Date(a.em) - new Date(b.em));
  };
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
    const barrado = await barradoPeloFiltro(sb, alvo.conversa ? 'Chat (conversa privada)' : 'Chat', texto);
    if (barrado) { setErro(barrado); return; }
    const { error } = await sb.rpc('enviar_chat', { p_sala: alvo.conversa ? 'privado' : alvo.sala, p_texto: prepararRecuo(texto, false), p_imagem: imagem, p_conversa: alvo.conversa || null, p_mencoes: ments, p_todos: citados.includes('todos') && texto.includes('@todos'), p_resposta: respondendo?.id || null });
    if (error) {
      setErro(error.message); if (/regras/.test(error.message)) setRegrasOk(false);
      const seg = error.message.match(/espere (\d+) s/); if (seg) setLiberaEm((l) => ({ ...l, [k]: Date.now() + Number(seg[1]) * 1000 }));
      return false;
    }
    if (lentoAqui) setLiberaEm((l) => ({ ...l, [k]: Date.now() + lentoAqui * 1000 }));
    canalDig.current?.send({ type: 'broadcast', event: 'dig', payload: { k, perfil: eu, parou: true } }); ultimoDig.current = 0;
    setTexto(''); setCitados([]); setRespondendo(null); colado.current = true; return true;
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
  const reagir = async (m, emoji) => {
    setReagindo(null);
    const meu = (reacoes[m.id] || []).some((x) => x.perfil === eu && x.emoji === emoji);
    setReacoes((r) => ({ ...r, [m.id]: meu ? (r[m.id] || []).filter((x) => !(x.perfil === eu && x.emoji === emoji)) : [...(r[m.id] || []), { mensagem: m.id, perfil: eu, emoji }] }));
    const { error } = await sb.rpc('reagir_chat', { p_mensagem: m.id, p_emoji: emoji });
    if (error) { setErro(error.message); carregar(alvo); }
  };
  const salvarEdicao = async () => {
    const t = editando.texto;
    const ments = Object.keys(membros).filter((id) => id !== eu && t.includes('@' + membros[id].nome));
    const barrado = await barradoPeloFiltro(sb, 'Chat (edição)', t);
    if (barrado) { setErro(barrado); return; }
    const { error } = await sb.rpc('editar_chat', { p_id: editando.id, p_texto: prepararRecuo(t, false), p_mencoes: ments, p_motivo: editando.motivo || null });
    if (error) setErro(error.message); else setEditando(null);
  };
  const fixar = async (m, sim) => {
    const { error } = await sb.rpc('fixar_chat', { p_id: m.id, p_fixar: sim });
    if (error) setErro(error.message);
  };
  const abrirFixadas = async () => {
    setPainel('fixadas');
    if (!sb) return;
    let q = sb.from('chat_mensagens').select('*').not('fixada_em', 'is', null).eq('apagada', false).order('fixada_em', { ascending: false }).limit(50);
    q = alvo.conversa ? q.eq('conversa', alvo.conversa) : q.eq('sala', alvo.sala);
    const { data } = await q; if (data) setFixadas(data);
  };
  const irPara = (id) => {
    setPainel(null);
    const el = document.getElementById('m-' + id);
    if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.remove('cg-destaque'); void el.offsetWidth; el.classList.add('cg-destaque'); }
    else setErro('Essa mensagem é antiga demais para aparecer aqui.');
  };
  // resultado de busca: se a mensagem é antiga e não está carregada, carrega a partir dela
  const irParaBusca = async (id) => {
    setPainel(null);
    if (!document.getElementById('m-' + id)) {
      let q = sb.from('chat_mensagens').select('*').gte('id', id).order('id').limit(400);
      q = alvo.conversa ? q.eq('conversa', alvo.conversa) : q.eq('sala', alvo.sala);
      const { data } = await q;
      if (data?.length) setMsgs((mm) => { const mapa = new Map([...(mm[k] || []), ...data].map((x) => [x.id, x])); return { ...mm, [k]: [...mapa.values()].sort((a, b) => a.id - b.id) }; });
    }
    colado.current = false;
    let n = 0; const tentar = () => { const el = document.getElementById('m-' + id); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.remove('cg-destaque'); void el.offsetWidth; el.classList.add('cg-destaque'); } else if (n++ < 10) setTimeout(tentar, 120); };
    setTimeout(tentar, 80);
  };
  // veio da busca geral: depois de abrir a sala, vai até a mensagem
  const pendente = useRef(null);
  useEffect(() => { if (pendente.current && msgs[k]) { const id = pendente.current; pendente.current = null; setTimeout(() => irParaBusca(id), 150); } }, [k, !!msgs[k]]); // eslint-disable-line
  const trechoDe = (m) => (m ? (m.apagada ? 'mensagem apagada' : (m.texto || '').replace(/[*_]/g, '').slice(0, 120) || '🖼 imagem') : 'mensagem anterior');
  const podeFixar = alvo.conversa ? true : equipe;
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
        <BuscaGeral sb={sb} membros={membros} conversas={conversas} nomeConversa={nomeConversa} onIr={(alvoNovo, id) => { pendente.current = id; setAlvo(alvoNovo); setVerLado(false); if ((alvoNovo.conversa ? 'c' + alvoNovo.conversa : 's' + alvoNovo.sala) === k) { pendente.current = null; irParaBusca(id); } }} />
        <div className="chat-lado-tit">Salas</div>
        {salas.map((s) => (
          <button key={s} className={`chat-item ${k === 's' + s ? 'on' : ''}`} onClick={() => setAlvo({ sala: s })}>
            <span>{SALAS[s][0]} {SALAS[s][1]}</span>{naoLidas['s' + s] > 0 && <span className="contador">{fmtContagem(naoLidas['s' + s])}</span>}
          </button>
        ))}
        <div className="chat-lado-tit row" style={{ justifyContent: 'space-between' }}>Conversas privadas <button className="btn btn-ico" style={{ width: 26, height: 26 }} title="Nova conversa" aria-label="Nova conversa" onClick={() => setPainel('nova')}>＋</button></div>
        {!conversas.length && <p className="small muted" style={{ padding: '0 10px', margin: 0 }}>Nenhuma ainda. Toque em ＋ para chamar alguém.</p>}
        {conversas.map((c) => (
          <button key={c.id} className={`chat-item ${k === 'c' + c.id ? 'on' : ''}`} onClick={() => setAlvo({ conversa: c.id })}>
            <span className="chat-conv-nome">{c.membros.length > 2 ? '👥' : '💬'} {nomeConversa(c)}</span>{naoLidas['c' + c.id] > 0 && <span className="contador">{fmtContagem(naoLidas['c' + c.id])}</span>}
          </button>
        ))}
        <div style={{ flex: 1 }} />
        <button className="chat-item" onClick={() => setPainel('regras')}>📜 Regras do Chat</button>
        <button className="chat-item" onClick={() => setPainel('avisos')}>🔔 Avisos do Chat</button>
      </aside>

      <main className="chat-main">
        <header className="chat-cab">
          <button ref={botaoLado} className="btn btn-ico so-estreito" onClick={() => setVerLado(!verLado)} aria-label="Salas e conversas">☰{total > 0 && <span className="contador">{fmtContagem(total)}</span>}</button>
          <div style={{ minWidth: 0, flex: 1 }}>
            <b className="chat-tit">{alvo.conversa ? '' : SALAS[alvo.sala]?.[0] + ' '}{titulo}</b>
            <div className="small muted chat-sub">{alvo.conversa ? `${conv?.membros.length || 0} pessoas · só elas veem esta conversa` : SALAS[alvo.sala]?.[2]}</div>
          </div>
          {(lento[alvo.sala] > 0 && !alvo.conversa && !equipe) && <span className="tag lento-tag" title="Modo lento: cada pessoa espera entre uma mensagem e outra (a equipe não espera)">🐢 {LENTOS.find(([v]) => v === lento[alvo.sala])?.[1] || lento[alvo.sala] + ' s'}</span>}
          <span className="zoom-chat" role="group" aria-label="Tamanho do texto">
            <button className="btn" onClick={() => mudarZoom(-0.1)} disabled={zoom <= 0.5} aria-label="Diminuir o texto">A−</button>
            <button className="btn" onClick={() => mudarZoom(0)} title="Voltar ao normal">{Math.round(zoom * 100)}%</button>
            <button className="btn" onClick={() => mudarZoom(0.1)} disabled={zoom >= 1.8} aria-label="Aumentar o texto">A+</button>
          </span>
          <button className="btn" onClick={() => setPainel('busca')} title="Buscar nesta conversa" aria-label="Buscar nesta conversa">🔍</button>
          <button className="btn" onClick={abrirFixadas} title="Mensagens fixadas" aria-label="Mensagens fixadas">📌{fixadas.length > 0 && <span className="small"> {fixadas.length}</span>}</button>
          {equipe && !alvo.conversa && <select className="lento-sel" value={lento[alvo.sala] || 0} title="Modo lento" aria-label="Modo lento" onChange={async (e) => { const v = Number(e.target.value); const { error } = await sb.rpc('definir_lento', { p_sala: alvo.sala, p_segundos: v }); if (error) setErro(error.message); else setLento((l) => ({ ...l, [alvo.sala]: v })); }}>
            {LENTOS.map(([v, t]) => <option key={v} value={v}>🐢 {v ? t : 'Modo lento: não'}</option>)}
          </select>}
          {alvo.conversa && <>
            <button className="btn" onClick={() => setPainel('membros')} title="Quem está na conversa">👥</button>
            <button className="btn" onClick={() => setPainel('convidar')}>＋ Chamar</button>
            <button className="btn" onClick={sair}>Sair</button>
          </>}
        </header>
        <div className="lista-com-fim">
        <div className="chat-lista" ref={lista} onScroll={rolou} style={{ '--zoom': zoom }}>
          {!msgs[k] && !erro && <p className="small muted">Carregando…</p>}
          {msgs[k] && !visiveis.length && <p className="small muted" style={{ textAlign: 'center', marginTop: 30 }}>Nenhuma mensagem ainda. Diga oi! 👋</p>}
          {visiveis.map((m, i) => {
            if (m.apagada) { const todas = visiveis.filter((x) => x.apagada).map((x) => x.id); return <AvisoApagada key={m.id} de={membros[m.autor]?.nome} por={m.apagada_por ? membros[m.apagada_por]?.nome || 'equipe' : null} em={m.apagada_em} onOcultar={() => dispensarChat(m.id)} onOcultarTodos={() => dispensarChat(todas)} total={todas.length} />; }
            const p = membros[m.autor]; const ant = visiveis[i - 1];
            const junto = ant && ant.autor === m.autor && !ant.apagada && new Date(m.criada_em) - new Date(ant.criada_em) < 5 * 60e3;
            const pramim = m.todos || (m.mencoes || []).includes(eu);
            return (
              <div key={m.id} id={`m-${m.id}`} data-mid={m.id} className={`cg-msg ${junto ? 'junto' : ''} ${pramim ? 'pra-mim' : ''} ${tocada === m.id ? 'tocada' : ''}`}
                onClick={(e) => { if (matchMedia('(hover: none)').matches && !e.target.closest('button, a, textarea, img')) setTocada(tocada === m.id ? null : m.id); }}>
                {!junto ? <Avatar perfil={p || { nome: '?' }} /> : <span className="cg-esp" title={hora(m.criada_em)} />}
                <div style={{ minWidth: 0, flex: 1 }}>
                  {!junto && <div className="small"><Link className="com-nome" href={`/membros/${m.autor}`}>{p?.nome || 'Membro'}</Link>{rotulosCargo(p).filter((r) => r !== 'Leitor').map((r) => <span key={r} className="tag cargo">{r}</span>)} <span className="muted">{hora(m.criada_em)}</span></div>}
                  {m.resposta && !m.apagada && (() => { const o = porId[m.resposta]; if (o?.apagada && !equipe) return null; return (
                    <button className="cg-resp" onClick={() => irPara(m.resposta)} title="Ir para a mensagem respondida">
                      <span>↪</span> <b>{o ? membros[o.autor]?.nome || 'Membro' : ''}</b> <span className="muted">{trechoDe(o)}</span>
                    </button>); })()}
                  {m.apagada ? <span className="small muted">mensagem apagada</span> : editando?.id === m.id ? (
                    <div className="cg-editar">
                      <Editor valor={editando.texto} setValor={(t) => setEditando((e) => ({ ...e, texto: t }))} onEnviar={salvarEdicao} enterEnvia autoFocus linhas={Math.min(8, editando.texto.split('\n').length + 1)} />
                      <CampoMotivo valor={editando.motivo} setValor={(t) => setEditando((e) => ({ ...e, motivo: t }))} onEnter={salvarEdicao} />
                      <div className="small muted">Enter salva · Shift+Enter quebra a linha · Tab dá recuo · <button className="link-btn" onClick={salvarEdicao}>salvar</button> · <button className="link-btn" onClick={() => setEditando(null)}>cancelar</button></div>
                    </div>
                  ) : <>
                    {m.texto && <div className="cg-texto">{corpo(m)}{m.editada_em && <SeloEditada em={m.editada_em} motivo={m.edit_motivo} />}</div>}
                    {m.imagem && <ImagemChat caminho={m.imagem} />}
                  </>}
                  {m.fixada_em && !m.apagada && <div className="small muted">📌 fixada{m.fixada_por ? ' por ' + (membros[m.fixada_por]?.nome || 'equipe') : ''}</div>}
                  {!m.apagada && reacoes[m.id]?.length > 0 && (
                    <div className="cg-reacoes">
                      {Object.entries((reacoes[m.id] || []).reduce((a, x) => { (a[x.emoji] ||= []).push(x.perfil); return a; }, {})).map(([e, quem]) => (
                        <button key={e} className={`cg-reacao ${quem.includes(eu) ? 'minha' : ''}`} onClick={() => reagir(m, e)} title={quem.map((id) => membros[id]?.nome || 'Membro').join(', ')}>{e} {quem.length}</button>
                      ))}
                      <button className="cg-reacao mais" onClick={() => setReagindo(m.id)} aria-label="Reagir">＋</button>
                    </div>
                  )}
                  {i === visiveis.length - 1 && !m.apagada && (() => { const q = quemViu(m); return q.length > 0 && (
                    <button className="cg-vistos" onClick={() => setVerVistos(m)} title="Ver quem visualizou">
                      {q.slice(0, 5).map((v) => <Avatar key={v.perfil} perfil={membros[v.perfil] || { nome: '?' }} />)}
                      <span>Visto por {q.length > 3 ? q.length + ' pessoas' : q.map((v) => membros[v.perfil]?.nome || 'Membro').join(', ')}</span>
                    </button>); })()}
                  {reagindo === m.id && (
                    <div className="reagir-pop" ref={reagirRef}>
                      {RAPIDOS.map((e) => <button key={e} onClick={() => reagir(m, e)}>{e}</button>)}
                    </div>
                  )}
                </div>
                {!m.apagada && editando?.id !== m.id && (
                  <span className="cg-acoes">
                    <button className="btn btn-ico" title="Reagir" aria-label="Reagir" onClick={() => setReagindo(reagindo === m.id ? null : m.id)}>😊</button>
                    <button className="btn btn-ico" title="Visto por" aria-label="Visto por" onClick={() => setVerVistos(m)}>👁</button>
                    <button className="btn btn-ico" title="Responder" aria-label="Responder" onClick={() => { setRespondendo(m); document.querySelector('.chat-envio-geral textarea')?.focus(); }}>↩</button>
                    {m.autor === eu && m.texto && <button className="btn btn-ico" title="Editar" aria-label="Editar mensagem" onClick={() => setEditando({ id: m.id, texto: m.texto })}>✏️</button>}
                    {podeFixar && <button className="btn btn-ico" title={m.fixada_em ? 'Desafixar' : 'Fixar'} aria-label={m.fixada_em ? 'Desafixar' : 'Fixar'} onClick={() => fixar(m, !m.fixada_em)}>{m.fixada_em ? '📍' : '📌'}</button>}
                    {m.autor !== eu && <BotaoDenunciar tipo="chat" alvo={m.id} rotulo="🚩" className="btn btn-ico" />}
                    {(m.autor === eu || equipe) && <button className="btn btn-ico" title="Apagar" aria-label="Apagar mensagem" onClick={() => apagar(m)}>🗑</button>}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <BotaoFim visivel={longe} n={novasAbaixo} onClick={() => { const el = lista.current; el?.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }); }} />
        </div>
        {erro && <div className="msg erro" style={{ margin: '0 12px 6px' }}>{erro} <button className="link-btn" onClick={() => setErro('')}>ok</button></div>}
        <div className="chat-envio-geral">
          {!alvo.conversa && !regrasOk ? (
            <div className="regras-aviso">
              <span>📜 Antes de escrever aqui, leia as regras do Chat.</span>
              <button className="btn primary" onClick={() => setPainel('regras')}>Ler as regras</button>
            </div>
          ) : (
            <>
            {respondendo && (
              <div className="resp-barra">
                <span>↩ Respondendo a <b>{membros[respondendo.autor]?.nome || 'Membro'}</b>: <span className="muted">{trechoDe(respondendo)}</span></span>
                <button className="btn btn-ico" onClick={() => setRespondendo(null)} aria-label="Cancelar resposta">✕</button>
              </div>
            )}
            <Compositor valor={texto} setValor={(v) => { setTexto(v); avisarDigitando(v); }} desabilitado={espera > 0} onEnviar={() => enviar()} enterEnvia maxLinhas={6} placeholder={espera > 0 ? `Modo lento: espere ${espera} s…` : `Mensagem em ${titulo}… (@ para citar)`} onImagem={comImagem}
              mencionaveis={quemPodeCitar} onMencionar={(id) => setCitados((c) => [...new Set([...c, id])])} />
            </>
          )}
          <div className="chat-rodape small muted">
            {quemDigita.length > 0 ? <span className="digitando-pill"><span className="pontos" aria-hidden="true"><i /><i /><i /></span>{quemDigita.length > 3 ? 'Várias pessoas estão digitando…' : <><b>{quemDigita.join(', ')}</b>&nbsp;{quemDigita.length > 1 ? 'estão digitando…' : 'está digitando…'}</>}</span> : <span />}
            {espera > 0 && <span>🐢 Modo lento: você pode mandar de novo em {espera} s</span>}
          </div>
        </div>
      </main>

      {verVistos && <VistosModal m={verVistos} lista={quemViu(verVistos)} membros={membros} total={Object.keys(membros).length} onFechar={() => setVerVistos(null)} />}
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
            {painel === 'busca' && <BuscaChat sb={sb} alvo={alvo} membros={membros} onIr={irParaBusca} onFechar={() => setPainel(null)} />}
            {painel === 'fixadas' && (
              <div style={{ display: 'grid', gap: 8 }}>
                <b>📌 Mensagens fixadas</b>
                {!fixadas.length && <p className="small muted" style={{ margin: 0 }}>Nenhuma mensagem fixada aqui.{podeFixar ? ' Passe o mouse numa mensagem e toque em 📌.' : ''}</p>}
                <div className="fixadas-lista">
                  {fixadas.map((m) => (
                    <div key={m.id} className="fixada-item">
                      <div className="small"><b>{membros[m.autor]?.nome || 'Membro'}</b> <span className="muted">{hora(m.criada_em)}</span></div>
                      <div className="cg-texto">{m.texto ? corpo(m) : '🖼 imagem'}</div>
                      <div className="row small" style={{ gap: 8 }}><button className="link-btn" onClick={() => irPara(m.id)}>Ir para a mensagem</button>{podeFixar && <button className="link-btn" onClick={() => { fixar(m, false); setFixadas((f) => f.filter((x) => x.id !== m.id)); }}>Desafixar</button>}</div>
                    </div>
                  ))}
                </div>
                <button className="btn" onClick={() => setPainel(null)}>Fechar</button>
              </div>
            )}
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

function VistosModal({ m, lista, membros, onFechar }) {
  const ref = useRef(null);
  useFora(true, onFechar, ref, { blur: false });
  return (
    <div className="chat-modal-fundo">
      <div className="chat-modal card" ref={ref} role="dialog" style={{ display: 'grid', gap: 8 }}>
        <b>👁 Visto por</b>
        <div className="small muted" style={{ overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{(m.texto || '🖼 imagem').replace(/[*_]/g, '').slice(0, 100)}</div>
        {!lista.length && <p className="small muted" style={{ margin: 0 }}>Ninguém visualizou ainda (ou quem viu ocultou o "Visto por").</p>}
        <div className="fixadas-lista">
          {lista.map((v) => (
            <div key={v.perfil} className="row" style={{ gap: 8 }}>
              <Avatar perfil={membros[v.perfil] || { nome: '?' }} />
              <span style={{ flex: 1 }}>{membros[v.perfil]?.nome || 'Membro'}</span>
              <span className="small muted">{new Date(v.em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
            </div>
          ))}
        </div>
        <p className="small muted" style={{ margin: 0 }}>Quem marcou "Ocultar quando visualizei" na conta não aparece aqui, exceto para os editores e o Narrador.</p>
        <button className="btn" onClick={onFechar}>Fechar</button>
      </div>
    </div>
  );
}

// Busca de palavras na sala/conversa aberta (só o que a pessoa pode ver)
function BuscaChat({ sb, alvo, membros, onIr, onFechar }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);
  const t = useRef(null);
  useEffect(() => {
    clearTimeout(t.current);
    if (q.trim().length < 2 || !sb) { setRes(null); return; }
    t.current = setTimeout(async () => {
      let qy = sb.from('chat_mensagens').select('id, autor, texto, criada_em').eq('apagada', false).ilike('texto', padraoIlike(q)).order('id', { ascending: false }).limit(200);
      qy = alvo.conversa ? qy.eq('conversa', alvo.conversa) : qy.eq('sala', alvo.sala);
      const { data } = await qy;
      setRes((data || []).filter((m) => contem(m.texto, q)).slice(0, 60));
    }, 350);
    return () => clearTimeout(t.current);
  }, [q, alvo.sala, alvo.conversa]); // eslint-disable-line
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <b>🔍 Buscar nesta conversa</b>
      <input className="input" type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Escreva uma palavra…" />
      {res && <div className="small muted">{res.length ? `${res.length} resultado${res.length > 1 ? 's' : ''}` : 'Nada encontrado.'}</div>}
      <div className="busca-res" style={{ marginTop: 0 }}>
        {(res || []).map((m) => (
          <button key={m.id} className="busca-item" onClick={() => onIr(m.id)}>
            <div className="small"><b>{membros[m.autor]?.nome || 'Membro'}</b> <span className="muted">· {new Date(m.criada_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span></div>
            <div className="busca-trecho"><Marcado texto={trechoBusca(m.texto, q)} q={q} /></div>
          </button>
        ))}
      </div>
      <button className="btn" onClick={onFechar}>Fechar</button>
    </div>
  );
}

// Busca em todos os chats que a pessoa pode ver (salas e conversas privadas)
function BuscaGeral({ sb, membros, conversas, nomeConversa, onIr }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);
  const t = useRef(null);
  useEffect(() => {
    clearTimeout(t.current);
    if (q.trim().length < 2 || !sb) { setRes(null); return; }
    t.current = setTimeout(async () => {
      const { data } = await sb.from('chat_mensagens').select('id, sala, conversa, autor, texto, criada_em').eq('apagada', false).ilike('texto', padraoIlike(q)).order('id', { ascending: false }).limit(300);
      setRes((data || []).filter((m) => contem(m.texto, q)).slice(0, 80));
    }, 350);
    return () => clearTimeout(t.current);
  }, [q]); // eslint-disable-line
  const onde = (m) => { if (m.conversa) { const c = conversas.find((x) => x.id === m.conversa); return '💬 ' + (c ? nomeConversa(c) : 'Conversa privada'); } return (SALAS[m.sala]?.[0] || '') + ' ' + (SALAS[m.sala]?.[1] || m.sala); };
  return (
    <div className="busca-geral-chat">
      <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Buscar em todos os chats…" aria-label="Buscar em todos os chats" />
      {res && (
        <div className="busca-geral-res">
          <div className="small muted" style={{ padding: '2px 4px' }}>{res.length ? `${res.length} resultado${res.length > 1 ? 's' : ''}` : 'Nada encontrado.'}</div>
          {res.map((m) => (
            <button key={m.id} className="busca-item" onClick={() => { onIr(m.conversa ? { conversa: m.conversa } : { sala: m.sala }, m.id); setQ(''); }}>
              <div className="small"><b>{onde(m)}</b> <span className="muted">· {membros[m.autor]?.nome || 'Membro'} · {new Date(m.criada_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span></div>
              <div className="busca-trecho"><Marcado texto={trechoBusca(m.texto, q, 40, 70)} q={q} /></div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
