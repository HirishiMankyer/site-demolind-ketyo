'use client';
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { clienteNavegador } from '../../lib/supabase/browser';
import { montarLinker, comLinks } from '../../lib/fmt';
import { slugify } from '../../lib/slug';
import { rotuloRpg } from '../../lib/rpgs';
import { diferenca } from '../../lib/diff';
import { salvarCores } from '../../app/acoes/conta';
import { mudarEstado } from '../../app/acoes/wiki';
import Texto from './Texto';
import Editor from './Editor';
import PainelWiki from './PainelWiki';
import Dados from './Dados';
import Compositor from './Compositor';
import Contador from './Contador';
import Exportar from './Exportar';
import BotaoDenunciar from '../BotaoDenunciar';
import ImagemChat from '../ImagemChat';
import { enviarImagem } from '../../lib/imagens';
import { useFora } from '../../lib/useFora';
import { useFixados } from '../../lib/fixados';
import { rotulosCargo } from '../../lib/cargos';
import SeguirSessao from '../SeguirSessao';
import Avatar from '../Avatar';
import IconeDispositivo from '../IconeDispositivo';
import { prepararRecuo, lerRecuoAuto, converterTravessoes, lerTravessaoAuto } from '../../lib/campoTexto';
import { contem, trechoBusca } from '../../lib/textoBusca';
import { Marcado } from '../BuscaTextos';
import AvisoApagada from '../AvisoApagada';
import SeloEditada, { CampoMotivo } from '../SeloEditada';
import { useDispensadas } from '../../lib/dispensadas';
import { ultimoVisivel, pertoDoFim, salvarPosicao, restaurarPosicao } from '../../lib/rolagem';
import BotaoFim from '../BotaoFim';
import { useSessoesNaoLidas, rotuloCanal } from '../../lib/sessoesNaoLidas';
import { IconeImagens, FaixaAnexos, BotaoCopiar, MAX_IMAGENS } from './ImagensMensagem';
import { marcarLidasDoLink } from '../../app/acoes/avisos';
import { textoRetorno } from '../../lib/retorno';

const TZ = 'America/Sao_Paulo';
const hora = (d) => new Date(d).toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const diaHora = (d) => `${new Date(d).toLocaleDateString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit' })} às ${hora(d)}`;
const dataHora = (d) => `${new Date(d).toLocaleDateString('pt-BR', { timeZone: TZ })} às ${hora(d)}`;
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const SC_OPCOES = [[0, 'Fechar agora'], [30, '30 minutos'], [60, '1 hora'], [180, '3 horas'], [1440, '1 dia'], [10080, '7 dias']];
const COR_NARRADOR = '#7c3aed', COR_JOGADOR = '#16a34a';
const lerLocal = (k, padrao) => { try { const v = localStorage.getItem(k); return v === null ? padrao : JSON.parse(v); } catch { return padrao; } };
const gravarLocal = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export default function SessaoAoVivo({ coresPadrao = {}, capInicial, msgsIniciais, objecoesIniciais, vistosIniciais, viewer, membros, termos, ocultas, paginas, recentes, jogadoresDisp }) {
  const router = useRouter();
  const params = useSearchParams();
  const [cap, setCap] = useState(capInicial);
  const [msgs, setMsgs] = useState(msgsIniciais);
  const [objecoes, setObjecoes] = useState(objecoesIniciais);
  const [vistos, setVistos] = useState(vistosIniciais);
  const [aba, setAba] = useState('cena');           // celular: cena | lado | capitulos
  const [lado, setLado] = useState('chats');        // painel direito: chats | wiki
  const [chat, setChat] = useState('sc');
  const [pagina, setPagina] = useState(null);
  const [texto, setTexto] = useState('');
  const [anexos, setAnexos] = useState([]); // imagens escolhidas para a próxima A.N./A.P. (até 5)
  const [textoChat, setTextoChat] = useState('');
  const [personagem, setPersonagem] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [agora, setAgora] = useState(() => Date.now());
  const [painel, setPainel] = useState(params?.get('edicoes') ? 'edicoes' : null); // encerrar | pausar | protagonistas | objecao | cores | edicoes
  const [marcada, setMarcada] = useState(null);
  const [conversa, setConversa] = useState('');
  const [editando, setEditando] = useState(null);   // { id, texto }
  const [verVistos, setVerVistos] = useState(null);
  const vistosRef = useRef(null);
  const painelRef = useRef(null), botoesCab = useRef(null);
  useFora(verVistos !== null, () => setVerVistos(null), vistosRef);
  // painéis do cabeçalho (Cores, Edições, Protagonistas, Objeção…) fecham ao clicar fora ou com Esc
  useFora(!!painel && !['encerrar', 'pausar'].includes(painel), () => setPainel(null), painelRef, botoesCab, { blur: false });
  const [ocultasSet, setOcultasSet] = useState(() => new Set(ocultas || []));
  const [citadaAgora, setCitadaAgora] = useState([]);
  const [semLinks, setSemLinks] = useState(false);
  const [esqFechada, setEsqFechada] = useState(false);
  const [dirFechada, setDirFechada] = useState(false);
  const [cores, setCores] = useState(viewer?.cores || {});
  const [celular, setCelular] = useState(false);
  const [digitando, setDigitando] = useState({});
  const [zoom, setZoom] = useState(1);
  useEffect(() => { const z = Number(lerLocal('dk-zoom-cena', 1)); if (z >= 0.5 && z <= 1.8) setZoom(z); }, []);
  const mudarZoom = (d) => setZoom((z) => { const n = d === 0 ? 1 : Math.min(1.8, Math.max(0.5, Math.round((z + d) * 10) / 10)); gravarLocal('dk-zoom-cena', n); return n; });
  const canalRef = useRef(null);
  const ultimoAviso = useRef({});
  useEffect(() => { const mq = window.matchMedia('(max-width: 1000px)'); const f = () => setCelular(mq.matches); f(); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, []);
  const lista = useRef(null);
  const colado = useRef(true);
  const sb = clienteNavegador();

  // preferências lembradas neste aparelho
  useEffect(() => {
    setSemLinks(lerLocal('dk-sem-links', false));
    const p = lerLocal('dk-paineis', {}); setEsqFechada(!!p.esq); setDirFechada(!!p.dir);
    if (!viewer) setCores(lerLocal('dk-cores', {}));
  }, [viewer]);
  useEffect(() => { gravarLocal('dk-paineis', { esq: esqFechada, dir: dirFechada }); document.body.classList.toggle('foco', esqFechada && dirFechada); return () => document.body.classList.remove('foco'); }, [esqFechada, dirFechada]);

  const linker = useMemo(() => montarLinker(termos), [termos]);
  const jogadores = useMemo(() => [...new Set((cap.protagonistas || []).map((p) => p.perfil))], [cap.protagonistas]);
  const souNarrador = viewer?.cargo === 'narrador';
  const souEquipe = souNarrador || viewer?.cargo === 'editor';
  const [dispensadas, dispensar, ocultoAviso] = useDispensadas('sessao', souEquipe);
  // apagadas: somem para todos; a equipe vê um aviso (até ocultar — e não volta mais)
  const mostrar = (m) => !m.apagada || (souEquipe && !ocultoAviso(m.id));
  const naoLidasCaps = useSessoesNaoLidas(!!viewer);
  // largura do painel da direita (cada membro regula a sua)
  const [largDir, setLargDir] = useState(360);
  useEffect(() => { const v = Number(lerLocal('dk-larg-dir', 360)); if (v) setLargDir(v); }, []);
  const telaRef = useRef(null);
  // celular: arrastar para o lado troca de aba (Cena → Chats → Wiki → On-line)
  const toque = useRef(null);
  const SEQ = [['cena'], ['lado', 'chats'], ['lado', 'wiki'], ['lado', 'espectadores']];
  const iniToque = (e) => {
    if (!celular || e.touches.length !== 1) return;
    const alvo = e.target;
    if (alvo.closest('textarea, input, select, .zoom-cena, .sessao-abas, [data-sem-gesto]')) return;
    // não atrapalha quem está rolando algo para o lado
    for (let el = alvo; el && el !== e.currentTarget; el = el.parentElement) if (el.scrollWidth > el.clientWidth + 4 && getComputedStyle(el).overflowX !== 'visible') return;
    toque.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
  };
  const fimToque = (e) => {
    const t0 = toque.current; toque.current = null;
    if (!t0 || !celular) return;
    const dx = e.changedTouches[0].clientX - t0.x, dy = e.changedTouches[0].clientY - t0.y;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.6 || Date.now() - t0.t > 700) return;
    const atual = aba === 'cena' ? 0 : aba === 'lado' ? Math.max(1, SEQ.findIndex(([a, l]) => a === 'lado' && l === lado)) : -1;
    if (atual < 0) return;
    const prox = SEQ[Math.max(0, Math.min(SEQ.length - 1, atual + (dx < 0 ? 1 : -1)))];
    setAba(prox[0]); if (prox[1]) { setLado(prox[1]); setDirFechada(false); }
  };
  const puxarDivisoria = (e) => {
    e.preventDefault();
    const tela = telaRef.current; if (!tela) return;
    const el = e.currentTarget; el.setPointerCapture?.(e.pointerId);
    document.body.classList.add('puxando');
    let ultimo = largDir;
    const mover = (ev) => {
      const r = tela.getBoundingClientRect();
      const max = Math.max(280, Math.min(900, r.width - (esqFechada ? 44 : 220) - 380));
      ultimo = Math.round(Math.min(max, Math.max(260, r.right - ev.clientX)));
      setLargDir(ultimo);
    };
    const soltar = () => { document.body.classList.remove('puxando'); el.removeEventListener('pointermove', mover); el.removeEventListener('pointerup', soltar); el.removeEventListener('pointercancel', soltar); gravarLocal('dk-larg-dir', ultimo); };
    el.addEventListener('pointermove', mover); el.addEventListener('pointerup', soltar); el.addEventListener('pointercancel', soltar);
  };
  const ajustarComTeclado = (e) => {
    const d = e.key === 'ArrowLeft' ? 20 : e.key === 'ArrowRight' ? -20 : 0;
    if (!d) return; e.preventDefault();
    setLargDir((w) => { const n = Math.min(900, Math.max(260, w + d)); gravarLocal('dk-larg-dir', n); return n; });
  };
  const souJogador = !!viewer && jogadores.includes(viewer.id);
  // jogador de qualquer sessão (cargo Jogador ou com protagonista): pode ver e escrever no SP
  const ehJogadorDe = (m) => !!m && (m.cargo === 'jogador' || (m.protagonistas?.length > 0));
  const souJogadorGeral = !!viewer && ehJogadorDe(viewer);
  const grupo = jogadores.length > 1;
  const meusPers = (cap.protagonistas || []).filter((p) => p.perfil === viewer?.id).map((p) => p.nome);
  const encerrado = cap.estado === 'encerrado';
  const podeVerSP = encerrado || souEquipe || souJogador || souJogadorGeral;
  const objecao = objecoes.find((o) => o.id === cap.objecao_ativa) || null;
  const naObjecao = !!objecao && !!viewer && objecao.participantes?.includes(viewer.id);
  const nome = (id) => membros[id]?.nome || 'Membro';
  const nomesPagina = useMemo(() => Object.fromEntries(paginas.map((p) => [p.slug, p.name])), [paginas]);
  const fichas = meusPers.map((n) => ({ nome: n, slug: slugify(n) })).filter((f) => nomesPagina[f.slug]);

  // ---------- tempo real ----------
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
    const [{ data: novas }, { data: c }, { data: obs }, { data: vs }] = await Promise.all([
      sb.from('mensagens').select('*').eq('capitulo', cap.id).or(`id.gt.${ultimoId.current},alterada_em.gt.${desde}`).order('id').limit(500),
      sb.from('capitulos').select('*').eq('id', cap.id).single(),
      sb.from('objecoes').select('*').eq('capitulo', cap.id),
      sb.from('vistos').select('perfil, ate, em, canal').eq('capitulo', cap.id).gt('em', desde)
    ]);
    if (novas?.length) juntar(novas);
    if (c) setCap(c);
    if (obs) setObjecoes(obs);
    if (vs?.length) setVistos((v) => [...v, ...vs]);
  }, [sb, cap.id, juntar]);

  useEffect(() => {
    if (!sb) return;
    const canal = sb.channel(`capitulo-${cap.id}`)
      .on('broadcast', { event: 'digitando' }, ({ payload }) => { if (payload?.id) setDigitando((d) => ({ ...d, [payload.id + payload.onde]: { ...payload, em: Date.now() } })); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mensagens', filter: `capitulo=eq.${cap.id}` }, (p) => { if (p.new?.id) juntar([p.new]); })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'capitulos', filter: `id=eq.${cap.id}` }, (p) => setCap((c) => ({ ...c, ...p.new })))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'objecoes', filter: `capitulo=eq.${cap.id}` }, (p) => { if (p.new?.id) setObjecoes((o) => [...o.filter((x) => x.id !== p.new.id), p.new]); })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'vistos', filter: `capitulo=eq.${cap.id}` }, (p) => { if (p.new) setVistos((v) => [...v, p.new]); })
      .subscribe();
    canalRef.current = canal;
    const t = setInterval(buscar, 10000);
    return () => { canalRef.current = null; sb.removeChannel(canal); clearInterval(t); };
  }, [sb, cap.id, juntar, buscar]);

  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 1000); return () => clearInterval(t); }, []);
  // quem está on-line (para a bolinha ao lado de cada protagonista)
  const [online, setOnline] = useState(null);
  const [presentes, setPresentes] = useState([]);
  // quem assiste passa a seguir o capítulo (avisos); dá para deixar de seguir no topo
  const [seguindo, setSeguindo] = useState(null);
  useEffect(() => {
    if (!viewer || cap.estado === 'encerrado') return;
    const sb = clienteNavegador();
    (async () => {
      await sb.rpc('seguir_ao_assistir', { p_capitulo: cap.id });
      const { data } = await sb.from('sessoes_seguidas').select('ativo').eq('capitulo', cap.id).maybeSingle();
      setSeguindo(data ? data.ativo : false);
    })();
  }, [viewer?.id, cap.id]); // eslint-disable-line
  const [semCab, setSemCab] = useState(false);
  useEffect(() => { try { setSemCab(localStorage.getItem('dk-sem-cab') === '1'); } catch {} }, []);
  const trocarCab = (v) => { setSemCab(v); try { localStorage.setItem('dk-sem-cab', v ? '1' : '0'); } catch {} };
  // Ocultar máximo (só no celular): some a barra do site, o cabeçalho e os painéis; ficam o título e as abas da sessão
  const [maxCel, setMaxCel] = useState(false);
  useEffect(() => { try { setMaxCel(localStorage.getItem('dk-max-cel') === '1'); } catch {} }, []);
  const trocarMax = (v) => { setMaxCel(v); if (v) setPainel(null); try { localStorage.setItem('dk-max-cel', v ? '1' : '0'); } catch {} };
  const maxAtivo = celular && maxCel;
  useEffect(() => {
    document.body.classList.toggle('sessao-max', maxAtivo);
    return () => document.body.classList.remove('sessao-max');
  }, [maxAtivo]);
  useEffect(() => {
    const sb = clienteNavegador(); let vivo = true;
    const ver = async () => { const { data } = await sb.rpc('membros_online'); if (vivo && data) { setOnline(new Set(data.map((m) => m.id))); setPresentes(data); } };
    ver(); const t = setInterval(ver, 5000); window.addEventListener('dk-presenca', ver);
    return () => { vivo = false; clearInterval(t); window.removeEventListener('dk-presenca', ver); };
  }, []);

  // "Visto por": avisa até qual mensagem a pessoa já viu, separado por conversa (cena, SC, SP, Objeção, privada)
  const vistoEnviado = useRef({});
  const olhando = useRef([]); // [[chave, ate], ...] do que está na tela agora
  useEffect(() => {
    if (!sb || !viewer) return;
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      for (const [chave, fn] of olhando.current) {
        const ate = typeof fn === 'function' ? fn() : fn;
        if (!ate || ate <= (vistoEnviado.current[chave] || 0)) continue;
        vistoEnviado.current[chave] = ate;
        setVistos((v) => [...v, { perfil: viewer.id, ate, em: new Date().toISOString(), canal: chave, local: true }]);
        sb.rpc('marcar_visto', { p_capitulo: cap.id, p_ate: ate, p_canal: chave }).then(({ error }) => {
          if (error && /marcar_visto/.test(error.message)) sb.rpc('marcar_visto', { p_capitulo: cap.id, p_ate: ate }); // banco ainda sem o chats-lidos.sql
          else if (!error) window.dispatchEvent(new Event('dk-sessao-lido'));
        });
      }
    }, 3000);
    return () => clearInterval(t);
  }, [sb, viewer, cap.id]);
  const chaveDe = (m) => (m.canal === 'privada' ? 'privada:' + m.conversa_com : m.canal);
  const primeiraVez = useMemo(() => { // perfil → lista [ate, em] ordenada
    const m = {};
    for (const v of vistos) (m[v.perfil] = m[v.perfil] || []).push(v);
    for (const k in m) m[k].sort((a, b) => a.ate - b.ate || new Date(a.em) - new Date(b.em));
    return m;
  }, [vistos]);
  const quemViu = useCallback((msg) => {
    const out = [];
    for (const [perfil, lst] of Object.entries(primeiraVez)) {
      if (perfil === msg.autor) continue;
      if (msg.canal === 'sp' && !(jogadores.includes(perfil) || ehJogadorDe(membros[perfil]) || ['narrador', 'editor'].includes(membros[perfil]?.cargo))) continue;
      if (msg.canal === 'privada' && !(perfil === msg.conversa_com || membros[perfil]?.cargo === 'narrador')) continue;
      const chave = chaveDe(msg);
      const v = lst.find((x) => x.ate >= msg.id && (!x.canal || x.canal === chave) && !x.local);
      if (v) out.push({ perfil, em: v.em, presente: jogadores.includes(perfil) });
    }
    return out.sort((a, b) => (b.presente - a.presente) || new Date(a.em) - new Date(b.em));
  }, [primeiraVez, jogadores, membros]);

  // rolagem
  const cena = useMemo(() => msgs.filter((m) => m.canal === 'cena' && !(m.tipo === 'marca' && m.desfeita) && mostrar(m)), [msgs, souEquipe, dispensadas, ocultoAviso]); // eslint-disable-line
  // volta para onde parou (por sessão e por chat); mensagens novas só descem a tela se estava no fim
  const chatLista = useRef(null);
  const coladoChat = useRef(true);
  const [longeCena, setLongeCena] = useState(false);
  const [longeChat, setLongeChat] = useState(false);
  const restaurado = useRef({});
  const chaveRolagem = (k) => `cap${cap.id}:${k}`;
  useLayoutEffect(() => {
    const el = lista.current; if (!el || !cena.length) return;
    if (!restaurado.current.cena) { restaurado.current.cena = true; colado.current = !restaurarPosicao(chaveRolagem('cena'), el); setLongeCena(!colado.current); return; }
    if (colado.current) el.scrollTop = el.scrollHeight;
  }, [cena.length]); // eslint-disable-line
  const tRol = useRef(null);
  const rolou = () => {
    const el = lista.current; if (!el) return;
    colado.current = pertoDoFim(el); setLongeCena(!colado.current);
    clearTimeout(tRol.current); tRol.current = setTimeout(() => salvarPosicao(chaveRolagem('cena'), el), 250);
  };
  const tRolChat = useRef(null);
  const rolouChat = () => {
    const el = chatLista.current; if (!el) return;
    coladoChat.current = pertoDoFim(el); setLongeChat(!coladoChat.current);
    clearTimeout(tRolChat.current); tRolChat.current = setTimeout(() => salvarPosicao(chaveRolagem(chaveChatRef.current), el), 250);
  };
  const irFim = (el, rapido) => el && el.scrollTo({ top: el.scrollHeight, behavior: rapido ? 'auto' : 'smooth' });

  // ---------- regras visíveis (as de verdade ficam no banco) ----------
  let podeCena = false, motivo = '';
  if (!viewer) motivo = 'Entre na sua conta para comentar no SC.';
  else if (encerrado) motivo = 'Capítulo encerrado.';
  else if (objecao) motivo = 'Objeção em andamento: a cena volta depois da Conclusão.';
  else if (cap.estado === 'pausado') motivo = `Sessão pausada. ${textoRetorno(cap)} O SP, o SC e as mensagens privadas continuam liberados.`;
  else if (souNarrador) { podeCena = cap.turno === 'narrador'; if (!podeCena) motivo = grupo ? 'Vez dos jogadores. Espere o "--".' : 'Vez do jogador. Espere o "-".'; }
  else if (souJogador) { podeCena = cap.turno === 'jogadores'; if (!podeCena) motivo = 'Vez do Narrador. Espere o "-".'; }
  else motivo = 'Você está assistindo. Comente no SC.';

  const ultimaCena = [...cena].reverse().find((m) => m.tipo !== 'sistema' && !m.apagada);
  const idade = ultimaCena ? (agora - new Date(ultimaCena.criada_em)) / 1000 : 0;
  const podeDesfazer = ultimaCena?.tipo === 'marca' && !encerrado && (souNarrador || (idade <= 60 && (ultimaCena.autor === viewer?.id || (ultimaCena.marca === 'fim_grupo' && souJogador))));
  const ausente = souNarrador && cap.ausencia_min > 0 && cap.estado === 'ao_vivo' && !objecao && cap.turno === 'jogadores' && cap.ausencia_desde
    ? { passou: Math.max(0, (agora - new Date(cap.ausencia_desde)) / 1000), limite: cap.ausencia_min * 60 } : null;
  const podeObjecao = !!viewer && !encerrado && !objecao && (souNarrador || souJogador);
  const citadasPendentes = (cap.ocultas_citadas || []).filter((s) => ocultasSet.has(s));
  const edicoesPend = souNarrador ? msgs.filter((m) => m.edicao_pendente && !m.apagada).length : 0;
  // abriu as Edições: os avisos de edição desta sessão contam como vistos
  useEffect(() => { if (painel === 'edicoes' && souNarrador) marcarLidasDoLink(`/sessoes/${cap.id}`, '?edicoes=1'); }, [painel, souNarrador, cap.id]);

  // ---------- lembrete de encerrar a ação (2 min depois da última A.N./A.P. sem "-") ----------
  const minhaPendente = useMemo(() => {
    if (!viewer || viewer.lembrete === 0 || cap.estado !== 'ao_vivo' || cap.objecao_ativa) return null;
    if (souNarrador ? cap.turno !== 'narrador' : !(souJogador && cap.turno === 'jogadores')) return null;
    const tipo = souNarrador ? 'an' : 'ap';
    let ult = null;
    for (const m of msgs) if (m.canal === 'cena' && m.autor === viewer.id && m.tipo === tipo && !m.apagada) ult = m;
    if (!ult) return null;
    const fechou = msgs.some((m) => m.canal === 'cena' && m.tipo === 'marca' && !m.desfeita && m.id > ult.id && (m.autor === viewer.id || m.muda_turno));
    return fechou ? null : ult;
  }, [msgs, viewer, cap.estado, cap.objecao_ativa, cap.turno, souNarrador, souJogador]);
  const [adiado, setAdiado] = useState({}); // mensagem → até quando o lembrete espera
  useEffect(() => { setAdiado(lerLocal('dk-lembrete-adiado', {})); }, []);
  const pendenteDesde = useRef({ id: null, em: 0, primeira: true });
  useEffect(() => {
    const pd = pendenteDesde.current;
    if (!minhaPendente) { if (pd.id) marcarLidasDoLink(`/sessoes/${cap.id}`, '?lembrete=1'); pd.id = null; pd.primeira = false; return; }
    if (pd.id !== minhaPendente.id) { pd.em = pd.primeira ? 0 : Date.now(); pd.id = minhaPendente.id; pd.primeira = false; }
  }, [minhaPendente?.id]); // eslint-disable-line
  const lembreteEm = minhaPendente ? Math.max(new Date(minhaPendente.criada_em).getTime() + (viewer?.lembrete || 2) * 60000, pendenteDesde.current.id === minhaPendente.id && pendenteDesde.current.em ? pendenteDesde.current.em + 60000 : 0, adiado[minhaPendente.id] || 0) : 0;
  const mostrarLembrete = !!minhaPendente && agora >= lembreteEm && !enviando;
  const adiarLembrete = () => {
    const ate = Date.now() + 10 * 60000;
    setAdiado((a) => { const n = { ...Object.fromEntries(Object.entries(a).filter(([, v]) => v > Date.now())), [minhaPendente.id]: ate }; gravarLocal('dk-lembrete-adiado', n); return n; });
    sb.rpc('adiar_lembrete', { p_capitulo: cap.id }).then(() => marcarLidasDoLink(`/sessoes/${cap.id}`, '?lembrete=1'));
  };

  const rpc = async (fn, args) => {
    setErro('');
    const { data, error } = await sb.rpc(fn, args);
    if (error) { setErro(error.message); return null; }
    buscar();
    return data ?? true;
  };

  // wiki oculta citada num A.N.
  const conferirOcultas = async (t) => {
    if (!souNarrador || !linker) return;
    const achadas = new Set();
    for (const p of comLinks([{ t }], linker)) if (p.link && ocultasSet.has(p.link)) achadas.add(p.link);
    const novas = [...achadas].filter((s) => !(cap.ocultas_citadas || []).includes(s));
    for (const s of novas) await sb.rpc('registrar_oculta_citada', { p_capitulo: cap.id, p_slug: s, p_nome: nomesPagina[s] || s });
    if (novas.length) setCitadaAgora((c) => [...new Set([...c, ...novas])]);
  };
  const publicarOculta = async (s) => {
    const r = await mudarEstado(s, 'publicada');
    if (r?.erro) { setErro(r.erro); return; }
    await sb.rpc('resolver_oculta_citada', { p_capitulo: cap.id, p_slug: s });
    setOcultasSet((o) => { const n = new Set(o); n.delete(s); return n; });
    setCitadaAgora((c) => c.filter((x) => x !== s));
    setAviso(`A wiki ${nomesPagina[s] || s} foi publicada. Todos foram avisados.`);
    buscar();
  };

  const subirImagensCena = (lista) => Promise.all(lista.map((a) => enviarImagem(a.file, `sessao/${cap.id}/cena/${viewer.id}`)));
  const erroImagens = (e) => (/definir_imagens|imagens/.test(e?.message || '') && /function|column|schema/.test(e?.message || '') ? 'Falta rodar o sessoes-imagens-lembretes.sql no Supabase.' : e?.message || String(e));
  const enviarCena = async (t) => {
    if (!t.trim() || enviando) return;
    setEnviando(true);
    const marca = ['-', '--'].includes(t.trim());
    const lista = marca ? [] : anexos;
    let caminhos = [];
    if (lista.length) {
      try { caminhos = await subirImagensCena(lista); } catch (e) { setErro('Não consegui enviar as imagens: ' + erroImagens(e)); setEnviando(false); return; }
    }
    const ok = await rpc('enviar_mensagem', { p_capitulo: cap.id, p_canal: 'cena', p_texto: prepararRecuo(lerTravessaoAuto() ? converterTravessoes(t) : t, lerRecuoAuto()), p_personagem: personagem || meusPers[0] || null, p_conversa_com: null });
    if (caminhos.length) {
      const r = ok ? await sb.rpc('definir_imagens', { p_mensagem: ok, p_imagens: caminhos }) : { error: null };
      if (!ok || r.error) { sb.storage.from('chat').remove(caminhos); if (r.error) setErro('A mensagem foi, mas as imagens não: ' + erroImagens(r.error)); }
      else { lista.forEach((a) => URL.revokeObjectURL(a.url)); setAnexos([]); buscar(); }
    }
    if (ok && t === texto) { setTexto(''); if (!marca) conferirOcultas(t); }
    setEnviando(false);
    colado.current = true; irFim(lista.current, true);
  };
  const canalChat = lado === 'chats' ? chat : 'sc';
  const localCap = `na sessão · ${rotuloRpg(cap)} cap. ${cap.numero}`;
  const fixados = useFixados();
  // ordem fixa: Narrador, protagonistas desta sessão, editores e depois os demais (fixados primeiro dentro de cada grupo, e por nome)
  const grupoEsp = (m) => (m.cargo === 'narrador' ? 0 : (cap.protagonistas || []).some((p) => p.perfil === m.id) ? 1 : m.cargo === 'editor' ? 2 : 3);
  const espectadores = presentes.filter((m) => m.local === localCap || m.id === viewer?.id)
    .sort((a, b) => grupoEsp(a) - grupoEsp(b) || (fixados.includes(b.id) - fixados.includes(a.id)) || a.nome.localeCompare(b.nome, 'pt-BR'));
  // "está digitando…": avisa os outros (no máx. a cada 2 s) e mostra quem digitou nos últimos 4 s
  const avisarDigitando = (onde) => {
    if (!viewer || !canalRef.current) return;
    const t = Date.now(); if (t - (ultimoAviso.current[onde] || 0) < 2000) return;
    ultimoAviso.current[onde] = t;
    const nomeAqui = onde === 'cena' && !souNarrador && meusPers.length ? `${viewer.nome} (${personagem || meusPers[0]})` : souNarrador && onde === 'cena' ? 'O Narrador' : viewer.nome;
    canalRef.current.send({ type: 'broadcast', event: 'digitando', payload: { id: viewer.id, nome: nomeAqui, onde } });
  };
  const quemDigita = (onde) => Object.values(digitando).filter((d) => d.onde === onde && d.id !== viewer?.id && agora - d.em < 4000).map((d) => d.nome);
  const frase = (l) => (l.length ? <span className="digitando-pill"><span className="pontos" aria-hidden="true"><i /><i /><i /></span>{l.length === 1 ? <><b>{l[0]}</b>&nbsp;está digitando…</> : <><b>{l.slice(0, -1).join(', ')}</b>&nbsp;e&nbsp;<b>{l[l.length - 1]}</b>&nbsp;estão digitando…</>}</span> : null);
  const rolar = async (expr, quem, motivo) => rpc('rolar_dados', { p_capitulo: cap.id, p_expr: expr, p_personagem: quem, p_motivo: motivo || null });
  const ehProt = (id) => cap.protagonistas.some((p) => p.perfil === id);
  const enviarChat = async () => {
    if (!textoChat.trim()) return;
    const ok = await rpc('enviar_mensagem', { p_capitulo: cap.id, p_canal: canalChat, p_texto: prepararRecuo(textoChat, false), p_personagem: null, p_conversa_com: canalChat === 'privada' && souNarrador ? conversa || null : null });
    if (ok) setTextoChat('');
  };
  // imagem nos chats: sobe o arquivo, manda a mensagem e anexa a imagem a ela
  const enviarImagemChat = async (arquivo) => {
    setErro('');
    try {
      const membro = canalChat === 'privada' ? (souNarrador ? conversa : viewer.id) : null;
      if (canalChat === 'privada' && !membro) throw new Error('Escolha a conversa.');
      const caminho = await enviarImagem(arquivo, `sessao/${cap.id}/${canalChat}${membro ? '/' + membro : ''}/${viewer.id}`);
      const { data: id, error } = await sb.rpc('enviar_mensagem', { p_capitulo: cap.id, p_canal: canalChat, p_texto: textoChat.trim() || '🖼', p_personagem: null, p_conversa_com: canalChat === 'privada' && souNarrador ? conversa || null : null });
      if (error) throw new Error(error.message);
      const r = await sb.rpc('anexar_imagem', { p_mensagem: id, p_imagem: caminho });
      if (r.error) throw new Error(/anexar_imagem/.test(r.error.message) ? 'Falta rodar o chat.sql no Supabase.' : r.error.message);
      setTextoChat(''); buscar();
    } catch (e) { setErro(e.message); }
  };
  const salvarEdicao = async () => {
    const ed = editando;
    if (ed.comImagens) {
      const m = msgs.find((x) => x.id === ed.id);
      const antes = m?.imagens || [];
      const mudou = ed.novas.length || antes.length !== ed.imagens.length;
      if (mudou) {
        let novos = [];
        try { novos = await subirImagensCena(ed.novas); } catch (e) { setErro('Não consegui enviar as imagens: ' + erroImagens(e)); return; }
        const { data: saiu, error } = await sb.rpc('definir_imagens', { p_mensagem: ed.id, p_imagens: [...ed.imagens, ...novos] });
        if (error) { if (novos.length) sb.storage.from('chat').remove(novos); setErro(erroImagens(error)); return; }
        if (saiu?.length) sb.storage.from('chat').remove(saiu);
        ed.novas.forEach((a) => URL.revokeObjectURL(a.url));
        setMsgs((l) => l.map((x) => (x.id === ed.id ? { ...x, imagens: [...ed.imagens, ...novos].length ? [...ed.imagens, ...novos] : null } : x)));
      }
      if (ed.texto.trim() === (m?.texto || '').trim()) { setEditando(null); buscar(); return; }
    }
    const r = await rpc('editar_mensagem', { p_mensagem: ed.id, p_texto: prepararRecuo(ed.texto, false), p_motivo: ed.motivo || null });
    if (!r) return;
    setEditando(null);
    if (r === 'pendente') setAviso(ed.comImagens ? 'As imagens já foram trocadas. A edição do texto foi enviada: todos continuam vendo a versão atual até o Narrador aprovar.' : 'Edição enviada. Todos continuam vendo a versão atual até o Narrador aprovar.');
  };
  // Ir até uma mensagem (busca, ou ?m=ID no endereço): abre o chat certo e pisca a mensagem
  const irParaMensagem = (m) => {
    if (!m) return;
    const piscar = (id) => { const el = document.getElementById(id); if (!el) return false; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.remove('achado'); void el.offsetWidth; el.classList.add('achado'); return true; };
    setPainel(null);
    if (m.canal === 'cena') { setAba('cena'); setTimeout(() => piscar('m-' + m.id), 120); return; }
    setLado('chats'); setDirFechada(false); setAba('lado');
    setChat(m.canal);
    if (m.canal === 'privada' && souNarrador && m.conversa_com) setConversa(m.conversa_com);
    let n = 0; const tentar = () => { if (!piscar('cm-' + m.id) && n++ < 10) setTimeout(tentar, 120); }; setTimeout(tentar, 120);
  };
  const irDoEndereco = useRef(false);
  useEffect(() => {
    if (irDoEndereco.current) return;
    const id = Number(new URLSearchParams(window.location.search).get('m')); if (!id) { irDoEndereco.current = true; return; }
    const m = msgs.find((x) => x.id === id); if (!m) return;
    irDoEndereco.current = true; setTimeout(() => irParaMensagem(m), 300);
  }, [msgs]); // eslint-disable-line
  const [buscaQ, setBuscaQ] = useState('');
  const achados = buscaQ.trim().length >= 2
    ? msgs.filter((m) => ['an', 'ap', 'texto'].includes(m.tipo) && !m.desfeita && !m.apagada && (m.canal !== 'objecao' || m.objecao === cap.objecao_ativa) && contem(m.texto, buscaQ)).slice(-150).reverse()
    : [];
  // quantas ações (A.N. e A.P.) há na cena, sem contar "-" e "--"
  const contagemAcoes = useMemo(() => {
    const vale = msgs.filter((m) => m.canal === 'cena' && (m.tipo === 'an' || m.tipo === 'ap') && !m.desfeita && !m.apagada);
    const porProt = {};
    for (const m of vale) if (m.tipo === 'ap') porProt[m.personagem || nome(m.autor)] = (porProt[m.personagem || nome(m.autor)] || 0) + 1;
    const nomes = [...(cap.protagonistas || []).map((p) => p.nome), ...Object.keys(porProt).filter((n) => !(cap.protagonistas || []).some((p) => p.nome === n))];
    return { total: vale.length, narrador: vale.filter((m) => m.tipo === 'an').length, prot: nomes.map((n) => ({ nome: n, n: porProt[n] || 0, presente: !cap.presentes || cap.presentes.includes(n) })) };
  }, [msgs, cap.protagonistas, cap.presentes]); // eslint-disable-line
  const abrirWiki = (slug) => { setPagina(slug); setLado('wiki'); setDirFechada(false); setAba('lado'); };
  const pausarOuEncerrar = (qual) => setPainel(qual === 'encerrar' ? 'encerrar' : 'pausar');
  // pausar com a data de volta (ou, já pausada, mudar a data); vazio = indeterminada
  const [volta, setVolta] = useState({ dia: '', hora: '' });
  useEffect(() => { if (painel === 'pausar') setVolta({ dia: cap.retorno_dia || '', hora: (cap.retorno_hora || '').slice(0, 5) }); }, [painel]); // eslint-disable-line
  const hojeSP = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const pausarCom = async () => {
    const { error } = await sb.rpc('pausar_sessao', { p_capitulo: cap.id, p_dia: volta.dia || null, p_hora: volta.dia && volta.hora ? volta.hora : null });
    if (error && /pausar_sessao/.test(error.message)) { if (cap.estado !== 'pausado') await rpc('pausar_capitulo', { p_capitulo: cap.id, p_pausar: true }); setErro('A data de volta precisa do sessoes-pausa.sql no Supabase. A sessão foi pausada sem data.'); }
    else if (error) { setErro(error.message); return; }
    setPainel(null); buscar();
  };

  // ---------- chats ----------
  const msgsChat = msgs.filter((m) => m.canal === chat && mostrar(m) && (chat !== 'privada' || !souNarrador || m.conversa_com === conversa) && (chat !== 'objecao' || m.objecao === cap.objecao_ativa));
  const conversas = souNarrador ? [...new Set(msgs.filter((m) => m.canal === 'privada').map((m) => m.conversa_com))] : [];

  // o que está na tela (para marcar como visto) e o que ainda não foi visto em cada conversa
  const chaveChat = chat === 'privada' ? (souNarrador ? (conversa ? 'privada:' + conversa : null) : viewer ? 'privada:' + viewer.id : null) : chat;
  const chaveChatRef = useRef(chaveChat); chaveChatRef.current = chaveChat;
  const cenaNaTela = !celular || aba === 'cena';
  const chatNaTela = lado === 'chats' && (celular ? aba === 'lado' : !dirFechada);
  const ultimoDa = (lista) => lista.reduce((a, m) => Math.max(a, m.id), 0);
  // conta como visto só o que apareceu na tela (como no Telegram)
  olhando.current = [
    ...(cenaNaTela ? [['cena', () => ultimoVisivel(lista.current)]] : []),
    ...(chatNaTela && chaveChat ? [[chaveChat, () => ultimoVisivel(chatLista.current)]] : [])
  ];
  const meuAte = (chave) => vistos.reduce((a, v) => (v.perfil === viewer?.id && (!v.canal || v.canal === chave) ? Math.max(a, v.ate) : a), 0);
  const cenaNovas = viewer ? cena.filter((m) => (m.tipo === 'an' || m.tipo === 'ap') && !m.apagada && m.autor !== viewer.id && m.id > meuAte('cena')).length : 0;
  const chatNovas = viewer && chaveChat ? msgsChat.filter((m) => !m.apagada && m.autor !== viewer.id && m.id > meuAte(chaveChat)).length : 0;
  const naoVistas = useMemo(() => {
    if (!viewer) return [];
    const meuAte = (chave) => vistos.reduce((a, v) => (v.perfil === viewer.id && (!v.canal || v.canal === chave) ? Math.max(a, v.ate) : a), 0);
    const chaves = [['sc', 'Chat S.C.'], ...(podeVerSP ? [['sp', 'Chat S.P.']] : []), ...(naObjecao ? [['objecao', 'Chat da Objeção']] : []),
      ...(souNarrador ? conversas.map((id) => ['privada:' + id, 'Privada · ' + nome(id)]) : [['privada:' + viewer.id, 'Privada · Narrador']])];
    return chaves.map(([chave, rotulo]) => {
      const ate = meuAte(chave);
      const n = msgs.filter((m) => m.canal !== 'cena' && chaveDe(m) === chave && m.autor !== viewer.id && m.id > ate && !m.desfeita && !m.apagada && (chave !== 'objecao' || m.objecao === cap.objecao_ativa)).length;
      return { chave, rotulo, n };
    });
  }, [msgs, vistos, viewer, podeVerSP, naObjecao, souNarrador, conversas.join(), chatNaTela, chaveChat, cap.objecao_ativa]); // eslint-disable-line
  useLayoutEffect(() => {
    const el = chatLista.current; if (!el || !chaveChat) return;
    if (restaurado.current.chat !== chaveChat) { restaurado.current.chat = chaveChat; coladoChat.current = !restaurarPosicao(chaveRolagem(chaveChat), el); setLongeChat(!coladoChat.current); return; }
    if (coladoChat.current) el.scrollTop = el.scrollHeight;
  }, [chaveChat, msgsChat.length, chatNaTela]); // eslint-disable-line
  // tudo o que falta ver nesta sessão (cena + chats), para os balões do título e da lista
  const daSessao = [{ chave: 'cena', rotulo: 'A.N./A.P.', n: cenaNovas }, ...naoVistas];
  const naoVistasDe = (pref) => naoVistas.filter((i) => i.chave === pref || (pref === 'privada' && i.chave.startsWith('privada:')));
  useEffect(() => { if (souNarrador && !conversa && conversas.length) setConversa(conversas[conversas.length - 1]); }, [souNarrador, conversa, conversas.length]);
  useEffect(() => { if (naObjecao) { setChat('objecao'); setLado('chats'); } else if (chat === 'objecao') setChat('sc'); }, [naObjecao]); // eslint-disable-line

  const corDe = (m) => (m.tipo === 'an' ? cores.narrador || COR_NARRADOR : cores['p:' + m.personagem] || coresPadrao[m.personagem] || COR_JOGADOR);
  const rotuloMarca = (m) => {
    if (m.texto) return m.texto;
    const quem = membros[m.autor]?.cargo === 'narrador' ? 'Narrador' : (cap.protagonistas.filter((p) => p.perfil === m.autor).map((p) => p.nome).join(', ') || nome(m.autor));
    if (m.marca === 'fim_grupo') return `Turno do grupo encerrado por ${quem}`;
    return quem === 'Narrador' ? 'O Narrador encerrou a ação' : `Fim da ação de ${quem}`;
  };
  const estadoTxt = encerrado ? 'Encerrado' : objecao ? 'Objeção' : cap.estado === 'pausado' ? 'Pausada' : cap.turno === 'narrador' ? 'Vez do Narrador' : grupo ? 'Vez dos jogadores' : 'Vez do jogador';
  const podeEditar = (m) => !!viewer && m.autor === viewer.id && ['an', 'ap', 'texto'].includes(m.tipo) && m.canal !== 'objecao' && !cap.revisado;

  const vistosDe = (m) => {
    const q = quemViu(m);
    if (m.canal === 'cena' && m.tipo === 'sistema') return null;
    if (!q.length) return null;
    return (
      <span className="vistos" ref={verVistos === m.id ? vistosRef : undefined}>
        <button className="link-btn" onClick={() => setVerVistos(verVistos === m.id ? null : m.id)}>Visto por {q.length}</button>
        {verVistos === m.id && (
          <div className="vistos-pop" role="dialog" aria-label="Quem visualizou">
            {q.map((x) => <div key={x.perfil} className={x.presente ? 'presente' : ''}><b>{nome(x.perfil)}</b> · {dataHora(x.em)}</div>)}
          </div>
        )}
      </span>
    );
  };
  const podeApagar = (m) => !!viewer && !m.apagada && !['marca', 'sistema'].includes(m.tipo) && (souEquipe || (m.autor === viewer.id && m.canal !== 'cena'));
  const apagar = async (m) => {
    if (!confirm(m.canal === 'cena' ? 'Apagar esta mensagem da cena? Ela some para todos (e da Biblioteca).' : 'Apagar esta mensagem? Ela some para todos.')) return;
    const { data, error } = await sb.rpc('apagar_mensagem', { p_id: m.id });
    if (error) { setErro(/apagar_mensagem/.test(error.message) ? 'Falta rodar o apagar-e-contagens.sql no Supabase.' : error.message); return; }
    const arquivos = [data, ...(m.imagens || [])].filter(Boolean);
    if (arquivos.length) sb.storage.from('chat').remove(arquivos);
    setMsgs((l) => l.map((x) => (x.id === m.id ? { ...x, apagada: true, apagada_por: viewer.id, apagada_em: new Date().toISOString(), texto: '', imagem: null, imagens: null } : x)));
  };
  const avisoApagada = (m, lista) => {
    const todas = lista.filter((x) => x.apagada).map((x) => x.id);
    return <AvisoApagada key={m.id} de={m.canal === 'cena' && m.tipo === 'an' ? 'Narrador' : m.personagem && m.canal === 'cena' ? `${m.personagem} (${nome(m.autor)})` : nome(m.autor)} por={m.apagada_por ? nome(m.apagada_por) : null} em={m.apagada_em} onOcultar={() => dispensar(m.id)} onOcultarTodos={() => dispensar(todas)} total={todas.length} />;
  };
  const acoesDe = (m) => (
    <span className="m-acoes">
      {!['marca', 'sistema', 'dado'].includes(m.tipo) && m.texto && !(m.imagem && m.texto === '🖼') && <BotaoCopiar texto={m.texto} />}
      {podeEditar(m) && <button className="link-btn" onClick={() => setEditando({ id: m.id, texto: m.texto, comImagens: m.canal === 'cena', imagens: m.imagens || [], novas: [] })}>Editar</button>}
      {podeObjecao && m.canal === 'cena' && <button className="link-btn" title="Levantar Objeção sobre esta mensagem" onClick={() => { setMarcada(m.id); setPainel('objecao'); }}>⚑ Objeção</button>}
      {viewer && m.canal !== 'cena' && m.autor !== viewer.id && <BotaoDenunciar tipo="sessao" alvo={m.id} />}
      {podeApagar(m) && <button className="link-btn apagar" onClick={() => apagar(m)} title="Apagar mensagem">Apagar</button>}
    </span>
  );
  const corpoDe = (m) => editando?.id === m.id ? (
    <div style={{ display: 'grid', gap: 6 }}>
      <Editor valor={editando.texto} setValor={(t) => setEditando((e) => ({ ...e, texto: t }))} onEnviar={salvarEdicao} autoFocus />
      {editando.comImagens && <FaixaAnexos caminhos={editando.imagens} setCaminhos={(l) => setEditando((e) => ({ ...e, imagens: l }))} arquivos={editando.novas} setArquivos={(l) => setEditando((e) => ({ ...e, novas: l }))} />}
      <CampoMotivo valor={editando.motivo} setValor={(t) => setEditando((e) => ({ ...e, motivo: t }))} onEnter={salvarEdicao} />
      <div className="row"><button className="btn primary" onClick={salvarEdicao}>Salvar edição</button><button className="btn" onClick={() => setEditando(null)}>Cancelar</button>{!souNarrador && <span className="small muted">{editando.comImagens ? 'O texto precisa da aprovação do Narrador; as imagens mudam na hora.' : 'O Narrador precisa aprovar.'}</span>}</div>
    </div>
  ) : <>{!(m.imagem && m.texto === '🖼') && <Texto texto={m.texto} linker={linker} ocultas={ocultasSet} onLink={abrirWiki} semLinks={semLinks} />}{m.imagem && <ImagemChat caminho={m.imagem} />}</>;
  const selosDe = (m) => <>{m.editada && <SeloEditada em={m.editada_em} motivo={m.edit_motivo} />}{m.edicao_pendente && <span className="tag oculta">edição pendente</span>}</>;

  const cols = celular ? undefined : `${esqFechada ? '44px' : '220px'} minmax(0, 1fr) ${dirFechada ? '44px' : largDir + 'px'}`;

  return (
    <div className="sessao-tela" ref={telaRef} style={{ gridTemplateColumns: cols }} onTouchStart={iniToque} onTouchEnd={fimToque}>
      <nav className="sessao-abas" aria-label="Seções da sessão">
        {[['cena', 'Cena'], ['lado', 'Chats e wiki'], ['capitulos', 'Capítulos']].map(([k, t]) => <button key={k} className="btn" aria-pressed={aba === k} onClick={() => setAba(k)}>{t}{k === 'lado' && <Contador itens={naoVistas} />}{k === 'capitulos' && <Contador itens={Object.entries(naoLidasCaps).filter(([id]) => Number(id) !== cap.id).flatMap(([, l]) => l).map((i, n) => ({ ...i, chave: i.grupo + i.chave + n }))} />}</button>)}
        {maxAtivo && aba !== 'cena' && <button className="btn sair-max" aria-label="Mostrar tudo de novo" title="Mostrar tudo de novo" onClick={() => trocarMax(false)}>⤡</button>}
      </nav>

      {esqFechada && !celular ? (
        <aside className="sessao-faixa esq"><button className="btn com-contador" title="Mostrar capítulos" aria-label="Mostrar capítulos" onClick={() => setEsqFechada(false)}>☰<Contador itens={Object.entries(naoLidasCaps).filter(([id]) => Number(id) !== cap.id).flatMap(([, l]) => l).map((i, n) => ({ ...i, chave: i.grupo + i.chave + n }))} /></button></aside>
      ) : (
        <aside className={`sessao-esq ${aba === 'capitulos' ? 'mostrar' : ''}`} aria-label="Capítulos recentes">
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}><b className="small">Capítulos</b><button className="btn so-pc" title="Recolher" aria-label="Recolher capítulos" onClick={() => setEsqFechada(true)}>‹</button></div>
          {recentes.map((g) => (
            <div key={g.rpg} style={{ marginBottom: 14 }}>
              <div className="small muted" style={{ fontWeight: 600, marginBottom: 4 }}>{g.rpg}</div>
              {g.lista.map((c) => (
                <Link key={c.id} href={c.tipo === 'narracao' ? `/biblioteca/${c.id}` : `/sessoes/${c.id}`} className={`cap-item ${c.id === cap.id ? 'on' : ''}`}>
                  <span>Cap. {c.numero}{c.titulo ? ` · ${c.titulo}` : ''}</span>
                  <span className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                    {c.estado !== 'encerrado' && <span className={`tag ${c.estado === 'pausado' ? 'tag-pausado' : 'tag-vivo'}`}>{c.estado === 'pausado' ? 'pausado' : 'ao vivo'}</span>}
                    {c.id === cap.id ? <Contador itens={daSessao} /> : <Contador itens={(naoLidasCaps[c.id] || []).map((i) => ({ ...i, rotulo: i.chave.startsWith('privada:') ? rotuloCanal(i.chave, nome(i.chave.slice(8))) : i.rotulo }))} />}
                  </span>
                </Link>
              ))}
            </div>
          ))}
          <Link className="small wl" href="/sessoes">Todas as sessões e a agenda</Link>
        </aside>
      )}

      <main className={`sessao-centro ${aba === 'cena' ? 'mostrar' : ''}`}>
        {(semCab || maxAtivo) && (
          <div className={`sessao-cab-mini ${maxAtivo ? 'max' : ''}`}>
            <span className={`estado ${encerrado ? 'fim' : objecao ? 'objecao' : cap.estado === 'pausado' ? 'pausa' : cap.turno}`}>{estadoTxt}</span>{cap.estado === 'pausado' && !encerrado && <span className="small muted volta-tag"> {textoRetorno(cap, true)}</span>}
            <span className="small muted" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{rotuloRpg(cap)} · Capítulo {cap.numero}{cap.titulo ? ` · ${cap.titulo}` : ''}</span>
            <Contador itens={daSessao} />
            <span className="com-contador">
              {maxAtivo
                ? <button className="btn" onClick={() => trocarMax(false)} aria-label="Mostrar tudo de novo" title="Mostrar tudo de novo">⤡ Mostrar</button>
                : <button className="btn" onClick={() => trocarCab(false)} aria-label="Mostrar cabeçalho">▾ Mostrar cabeçalho</button>}
              {edicoesPend > 0 && <BalaoEdicoes n={edicoesPend} onClick={() => setPainel('edicoes')} />}
            </span>
          </div>
        )}
        <header className="sessao-cab" hidden={semCab || maxAtivo}>
          <div style={{ minWidth: 0 }}>
            <div className="small muted">{rotuloRpg(cap)}</div>
            <h1>Capítulo {cap.numero}{cap.titulo ? ` · ${cap.titulo}` : ''}<Contador itens={daSessao} className="contador-titulo" /></h1>
            <div className="small muted">Protagonistas: {cap.protagonistas.map((p, i) => {
              const on = online?.has(p.perfil);
              return <span key={p.perfil + p.nome}>{i > 0 && ', '}<span className={`prot-status ${online ? (on ? 'on' : 'off') : ''}`} title={online ? (on ? 'On-line' : 'Off-line') : undefined} aria-label={online ? (on ? 'on-line' : 'off-line') : undefined} />{p.nome}</span>;
            })}{encerrado && <> · <Link className="wl" href={`/biblioteca/${cap.id}`}>ler na Biblioteca</Link></>}
              {' · '}<span className="contagem-acoes" tabIndex={0} aria-label={`${contagemAcoes.total} ações: Narrador ${contagemAcoes.narrador}, ` + contagemAcoes.prot.map((p) => `${p.nome} ${p.n}`).join(', ')}>
                📜 {contagemAcoes.total} {contagemAcoes.total === 1 ? 'ação' : 'ações'}
                <span className="contador-tip" role="tooltip">
                  <span><b>Narrador:</b> {contagemAcoes.narrador} {contagemAcoes.narrador === 1 ? 'ação' : 'ações'}</span>
                  {contagemAcoes.prot.map((p) => <span key={p.nome}><b>{p.nome}:</b> {p.n} {p.n === 1 ? 'ação' : 'ações'}{!p.presente ? ' (ausente)' : ''}</span>)}
                </span>
              </span></div>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end', gap: 6 }} ref={botoesCab}>
            <span className={`estado ${encerrado ? 'fim' : objecao ? 'objecao' : cap.estado === 'pausado' ? 'pausa' : cap.turno}`}>{estadoTxt}</span>{cap.estado === 'pausado' && !encerrado && <span className="small muted volta-tag"> {textoRetorno(cap, true)}</span>}
            {viewer && !souNarrador && !souJogador && seguindo !== null && !encerrado && <SeguirSessao key={String(seguindo)} capitulo={cap.id} inicial={seguindo} />}
            {souEquipe && <Exportar capitulo={cap.id} />}
            <button className="btn" aria-pressed={painel === 'busca'} title="Buscar um texto nesta sessão" onClick={() => setPainel(painel === 'busca' ? null : 'busca')}>🔍 Buscar</button>
            <button className="btn" title="Ocultar o cabeçalho" aria-label="Ocultar cabeçalho" onClick={() => trocarCab(true)}>▴ Ocultar</button>
            {celular && <button className="btn" title="Esconde tudo e deixa só o título e as abas da sessão, para ler a cena com mais espaço" onClick={() => trocarMax(true)}>⤢ Ocultar máximo</button>}
            <button className="btn so-pc" aria-pressed={esqFechada && dirFechada} onClick={() => { const f = !(esqFechada && dirFechada); setEsqFechada(f); setDirFechada(f); }}>Modo foco</button>
            <button className="btn" aria-pressed={semLinks} onClick={() => { setSemLinks(!semLinks); gravarLocal('dk-sem-links', !semLinks); }}>Ocultar links</button>
            <button className="btn" aria-pressed={painel === 'cores'} onClick={() => setPainel(painel === 'cores' ? null : 'cores')}>Cores</button>
            {podeObjecao && <button className="btn" onClick={() => { setMarcada(null); setPainel('objecao'); }}>Objeção</button>}
            {souNarrador && <BotaoEdicoes ativo={painel === 'edicoes'} onClick={() => setPainel(painel === 'edicoes' ? null : 'edicoes')} pendentes={edicoesPend} />}
            {souNarrador && !encerrado && (
              <>
                <button className="btn" onClick={() => (cap.estado === 'pausado' ? rpc('pausar_capitulo', { p_capitulo: cap.id, p_pausar: false }) : pausarOuEncerrar('pausar'))}>{cap.estado === 'pausado' ? 'Retomar' : 'Pausar'}</button>
                {cap.estado === 'pausado' && <button className="btn" aria-pressed={painel === 'pausar'} onClick={() => setPainel(painel === 'pausar' ? null : 'pausar')}>📅 Data de volta</button>}
                <button className="btn" aria-pressed={!!cap.dados_liberados} title={cap.dados_liberados ? 'Os protagonistas podem rolar dados. Clique para bloquear.' : 'Só você rola dados. Clique para liberar aos protagonistas.'} onClick={() => rpc('liberar_dados', { p_capitulo: cap.id, p_liberar: !cap.dados_liberados })}>🎲 {cap.dados_liberados ? 'Dados liberados' : 'Liberar dados'}</button>
                <button className="btn" onClick={() => setPainel(painel === 'protagonistas' ? null : 'protagonistas')}>Protagonistas</button>
                <button className="btn" aria-pressed={painel === 'ausencia'} title="Tempo máximo de ausência dos jogadores" onClick={() => setPainel(painel === 'ausencia' ? null : 'ausencia')}>⏱ {cap.ausencia_min > 0 ? `${cap.ausencia_min} min` : 'Sem limite'}</button>
                <button className="btn danger" onClick={() => pausarOuEncerrar('encerrar')}>Encerrar</button>
              </>
            )}
          </div>
        </header>

        {citadaAgora.filter((s) => ocultasSet.has(s)).map((s) => (
          <div key={s} className="aviso-equipe row" style={{ margin: '10px 18px 0', justifyContent: 'space-between' }}>
            <span>A wiki <b>{nomesPagina[s] || s}</b>, que está oculta, foi citada. Quer publicá-la agora?</span>
            <span className="row" style={{ gap: 6 }}><button className="btn primary" onClick={() => publicarOculta(s)}>Publicar agora</button><button className="btn" onClick={() => setCitadaAgora((c) => c.filter((x) => x !== s))}>Depois</button></span>
          </div>
        ))}
        <div ref={painelRef}>
        {painel === 'pausar' && (
          <div className="card painel-sessao">
            <b>{cap.estado === 'pausado' ? 'Mudar a data de volta' : 'Pausar a sessão'}</b>
            <p className="small" style={{ margin: '6px 0 8px' }}>Se já sabe quando a sessão volta, escolha o dia (e a hora, se quiser). Deixe vazio para "data de retorno indeterminada". Dá para marcar só o dia e pôr a hora depois, até no próprio dia da volta. Todos recebem o aviso de cada mudança, e no dia da volta chega um lembrete.</p>
            <div className="row" style={{ gap: 8 }}>
              <label className="small">Dia <input className="input" type="date" min={hojeSP} value={volta.dia} onChange={(e) => setVolta((v) => ({ ...v, dia: e.target.value }))} style={{ width: 'auto' }} /></label>
              <label className="small">Hora <input className="input" type="time" value={volta.hora} disabled={!volta.dia} onChange={(e) => setVolta((v) => ({ ...v, hora: e.target.value }))} style={{ width: 'auto' }} /></label>
              {(volta.dia || volta.hora) && <button className="link-btn" onClick={() => setVolta({ dia: '', hora: '' })}>Limpar (indeterminada)</button>}
            </div>
            <p className="small muted" style={{ margin: '6px 0 0' }}>{textoRetorno({ retorno_dia: volta.dia || null, retorno_hora: volta.dia && volta.hora ? volta.hora : null })}</p>
            {citadasPendentes.length > 0 && cap.estado !== 'pausado' && <>
              <p className="small" style={{ margin: '10px 0 6px' }}><b>Wikis ocultas citadas nesta sessão.</b> Quer publicar alguma antes de pausar?</p>
              <div style={{ display: 'grid', gap: 6 }}>{citadasPendentes.map((s) => <div key={s} className="row"><span style={{ flex: 1 }}>{nomesPagina[s] || s}</span><button className="btn primary" onClick={() => publicarOculta(s)}>Publicar agora</button></div>)}</div>
            </>}
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn primary" onClick={pausarCom}>{cap.estado === 'pausado' ? 'Salvar a data' : 'Pausar'}</button>
              <button className="btn" onClick={() => setPainel(null)}>Voltar</button>
            </div>
          </div>
        )}
        {painel === 'encerrar' && citadasPendentes.length > 0 && (
          <div className="card painel-sessao">
            <b>Wikis ocultas citadas nesta sessão</b>
            <p className="small" style={{ margin: '6px 0 8px' }}>Elas foram citadas num A.N. e continuam ocultas. Quer publicar alguma antes de {painel === 'pausar' ? 'pausar' : 'encerrar'}?</p>
            <div style={{ display: 'grid', gap: 6 }}>{citadasPendentes.map((s) => <div key={s} className="row"><span style={{ flex: 1 }}>{nomesPagina[s] || s}</span><button className="btn primary" onClick={() => publicarOculta(s)}>Publicar agora</button></div>)}</div>
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn" onClick={() => setPainel(null)}>Voltar</button>
            </div>
          </div>
        )}
        {painel === 'busca' && (
          <div className="card painel-sessao painel-busca">
            <div className="row" style={{ gap: 6 }}>
              <input className="input" type="search" autoFocus value={buscaQ} onChange={(e) => setBuscaQ(e.target.value)} placeholder="Buscar nesta sessão (cena, SC, SP, privadas)…" style={{ flex: 1 }} />
              <button className="btn" onClick={() => setPainel(null)}>Fechar</button>
            </div>
            {buscaQ.trim().length >= 2 && <div className="small muted" style={{ marginTop: 6 }}>{achados.length ? `${achados.length} resultado${achados.length > 1 ? 's' : ''} · clique para ir até a mensagem` : 'Nada encontrado nesta sessão.'}</div>}
            <div className="busca-res">
              {achados.map((m) => (
                <button key={m.id} className="busca-item" onClick={() => irParaMensagem(m)}>
                  <div className="small"><b>{m.canal === 'cena' ? (m.tipo === 'an' ? 'A.N.' : 'A.P.') : { sc: 'Chat S.C.', sp: 'Chat S.P.', objecao: 'Chat da Objeção', privada: 'Privada' }[m.canal]}</b> <span className="muted">· {m.canal === 'cena' ? (m.tipo === 'an' ? 'Narrador' : m.personagem) : nome(m.autor)} · {dataHora(m.criada_em)}</span></div>
                  <div className="busca-trecho"><Marcado texto={trechoBusca(m.texto, buscaQ)} q={buscaQ} /></div>
                </button>
              ))}
            </div>
          </div>
        )}
        {painel === 'ausencia' && <PainelAusencia atual={cap.ausencia_min} onCancelar={() => setPainel(null)} onSalvar={async (n) => { if (await rpc('mudar_ausencia', { p_capitulo: cap.id, p_min: n })) setPainel(null); }} />}
        {painel === 'encerrar' && <PainelEncerrar onCancelar={() => setPainel(null)} onConfirmar={async (min) => { if (await rpc('encerrar_capitulo', { p_capitulo: cap.id, p_sc_minutos: min })) setPainel(null); }} />}
        {painel === 'protagonistas' && <PainelProtagonistas atuais={cap.protagonistas} rpg={cap.rpg} jogadores={jogadoresDisp} onCancelar={() => setPainel(null)} onSalvar={async (l) => { if (await rpc('ajustar_protagonistas', { p_capitulo: cap.id, p_protagonistas: l })) setPainel(null); }} />}
        {painel === 'objecao' && <PainelObjecao marcada={cena.find((m) => m.id === marcada)} souNarrador={souNarrador} onCancelar={() => setPainel(null)} onLevantar={async (motivoObj) => { if (await rpc('levantar_objecao', { p_capitulo: cap.id, p_mensagem: marcada, p_motivo: motivoObj })) setPainel(null); }} />}
        {painel === 'cores' && <PainelCores cap={cap} padrao={coresPadrao} cores={cores} onMudar={(c) => { setCores(c); if (viewer) salvarCores(c); else gravarLocal('dk-cores', c); }} onFechar={() => setPainel(null)} />}
        {painel === 'edicoes' && souNarrador && <PainelEdicoes sb={sb} capitulo={cap.id} msgs={msgs} nome={nome} onDecidir={async (id, ap) => { await rpc('decidir_edicao', { p_edicao: id, p_aprovar: ap }); }} onFechar={() => { setPainel(null); if (params?.get('edicoes')) router.replace(`/sessoes/${cap.id}`); }} />}
        </div>

        {objecao && (
          <div className="objecao-faixa">
            <div><b>Objeção levantada por {nome(objecao.levantada_por)}.</b> A cena está parada até a Conclusão.{objecao.mensagem && <> <a href={`#m-${objecao.mensagem}`} className="wl">Ver a mensagem marcada</a></>}</div>
            {(souNarrador || objecao.levantada_por === viewer?.id) && <button className="btn primary" onClick={() => rpc('concluir_objecao', { p_capitulo: cap.id })}>Conclusão</button>}
          </div>
        )}

        <div className="lista-com-fim">
        <div className="cena" ref={lista} onScroll={rolou} aria-live="polite" style={{ '--zoom': zoom }}>
          <div className="zoom-cena" role="group" aria-label="Tamanho do texto">
            <button className="btn" onClick={() => mudarZoom(-0.1)} disabled={zoom <= 0.5} aria-label="Diminuir o texto" title="Diminuir">A−</button>
            <button className="btn zoom-val" onClick={() => mudarZoom(0)} title="Voltar ao normal">{Math.round(zoom * 100)}%</button>
            <button className="btn" onClick={() => mudarZoom(0.1)} disabled={zoom >= 1.8} aria-label="Aumentar o texto" title="Aumentar">A+</button>
          </div>
          {cena.map((m) => {
            if (m.apagada) return avisoApagada(m, cena);
            if (m.tipo === 'sistema') return <div key={m.id} data-mid={m.id} className="m-sistema">{m.texto}</div>;
            if (m.tipo === 'dado') return <div key={m.id} data-mid={m.id} className="m-dado"><span aria-hidden="true">🎲</span> <Texto texto={m.texto} semLinks />{souEquipe && <button className="link-btn apagar" style={{ marginLeft: 8 }} onClick={() => apagar(m)}>Apagar</button>}</div>;
            if (m.tipo === 'marca') return <div key={m.id} data-mid={m.id} className={`m-marca ${m.marca}`}><span>{rotuloMarca(m)} <time className="m-marca-hora" dateTime={m.criada_em} title={dataHora(m.criada_em)}>· {diaHora(m.criada_em)}</time></span></div>;
            const an = m.tipo === 'an';
            const cor = corDe(m);
            return (
              <article key={m.id} id={`m-${m.id}`} data-mid={m.id} className={`m ${an ? 'an' : 'ap'} ${objecao?.mensagem === m.id ? 'marcada' : ''}`} style={{ borderLeftColor: cor }}>
                <div className="m-cab">
                  <b style={{ color: cor }}>{an ? 'Narrador' : m.personagem}</b>
                  {!an && <span className="muted small"> · {nome(m.autor)}</span>}
                  {m.imagens?.length > 0 && <IconeImagens caminhos={m.imagens} />}
                  {selosDe(m)}
                  <span className="muted small" style={{ marginLeft: 'auto' }}>{hora(m.criada_em)}</span>
                </div>
                <div className="m-corpo">{corpoDe(m)}</div>
                <div className="m-rodape">{vistosDe(m)}{acoesDe(m)}</div>
              </article>
            );
          })}
          {!cena.length && <p className="muted small">Nada na cena ainda.</p>}
        </div>
        <BotaoFim visivel={longeCena} n={cenaNovas} onClick={() => irFim(lista.current)} />
        </div>

        {mostrarLembrete && (
          <div className="lembrete-acao" role="alertdialog" aria-label="Lembrete de encerrar a ação">
            <span className="lembrete-ico" aria-hidden="true">⏳</span>
            <span style={{ flex: 1, minWidth: 0 }}><b>Você ainda não encerrou sua ação.</b><br /><span className="small">Ainda vai enviar algo?</span></span>
            <span className="row" style={{ gap: 6 }}>
              <button className="btn primary" onClick={adiarLembrete}>Sim, mais 10 min</button>
              <button className="btn" onClick={() => enviarCena('-')}>Não, encerrar</button>
            </span>
          </div>
        )}
        {(podeDesfazer || ausente || aviso) && (
          <div className="sessao-aviso row">
            {aviso && <span className="small" style={{ flex: '1 1 100%' }}>{aviso} <button className="link-btn" onClick={() => setAviso('')}>ok</button></span>}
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

        {!encerrado && <div className="digitando" aria-live="polite">{frase(quemDigita('cena'))}</div>}
        {(souNarrador || souJogador) && !encerrado ? (
          <div className="sessao-envio">
            {souJogador && meusPers.length > 1 && (
              <label className="small">Como <select value={personagem || meusPers[0]} onChange={(e) => setPersonagem(e.target.value)}>{meusPers.map((n) => <option key={n}>{n}</option>)}</select></label>
            )}
            <Compositor recuoAuto historico travessaoAuto anexos={anexos} setAnexos={setAnexos} valor={texto} setValor={(v) => { setTexto(v); if (v) avisarDigitando('cena'); }} onEnviar={() => enviarCena(texto)} desabilitado={!podeCena || enviando}
              placeholder={podeCena ? (souNarrador ? 'A.N. do Narrador…' : 'Sua ação…') : motivo}
              esquerda={cap.estado === 'ao_vivo' ? <Dados liberado={cap.dados_liberados} souNarrador={souNarrador} pers={meusPers} rolar={rolar} compacto /> : null}
              vazio={<span className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                {souJogador && grupo && <button type="button" className="comp-ico" disabled={!podeCena || enviando} onClick={() => enviarCena('--')} title='Encerrar turno do grupo (o mesmo que "--")' aria-label="Encerrar turno do grupo">⏭</button>}
                <button type="button" className="comp-enviar fim" disabled={!podeCena || enviando} onClick={() => enviarCena('-')} title='Encerrar ação (o mesmo que "-")' aria-label="Encerrar ação">
                  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M6 5h3v14H6zM11 5l9 7-9 7z" /></svg>
                </button>
              </span>} />
            {!podeCena && <span className="small muted" style={{ paddingLeft: 6 }}>{motivo}</span>}
          </div>
        ) : <div className="sessao-envio small muted">{motivo}</div>}
        {erro && <div className="msg erro" style={{ margin: '0 18px 10px' }}>{erro} <button className="link-btn" onClick={() => setErro('')}>ok</button></div>}
      </main>

      {dirFechada && !celular ? (
        <aside className="sessao-faixa dir">
          <button className="btn com-contador" title="Mostrar chats" aria-label="Mostrar chats" onClick={() => { setLado('chats'); setDirFechada(false); }}>💬<Contador itens={naoVistas} /></button>
          <button className="btn" title="Mostrar wiki" aria-label="Mostrar wiki" onClick={() => { setLado('wiki'); setDirFechada(false); }}>📖</button>
          <button className="btn" title={`Espectadores (${espectadores.length})`} aria-label="Mostrar espectadores" onClick={() => { setLado('espectadores'); setDirFechada(false); }}>👥</button>
        </aside>
      ) : (
        <aside className={`sessao-dir ${aba === 'lado' ? 'mostrar' : ''}`} aria-label="Chats e wiki">
          {!celular && <div className="sessao-alca" role="separator" aria-orientation="vertical" aria-label="Arraste para mudar a largura do painel" title="Arraste para aumentar ou diminuir (dois cliques voltam ao normal)" tabIndex={0}
            onPointerDown={puxarDivisoria} onKeyDown={ajustarComTeclado} onDoubleClick={() => { setLargDir(360); gravarLocal('dk-larg-dir', 360); }} />}
          <div className="row" style={{ gap: 6, marginBottom: 8 }}>
            <button className="btn" aria-pressed={lado === 'chats'} onClick={() => setLado('chats')}>Chats<Contador itens={naoVistas} /></button>
            <button className="btn" aria-pressed={lado === 'wiki'} onClick={() => setLado('wiki')}>Wiki{fichas.length ? ' e ficha' : ''}</button>
            <button className="btn" aria-pressed={lado === 'espectadores'} onClick={() => setLado('espectadores')} title="Quem está acompanhando agora">👥 {espectadores.length}</button>
            <span style={{ flex: 1 }} />
            <button className="btn so-pc" title="Recolher" aria-label="Recolher painel" onClick={() => setDirFechada(true)}>›</button>
          </div>
          {lado === 'espectadores' ? (
            <div className="painel-espectadores">
              <b style={{ fontSize: 14 }}>Acompanhando agora · {espectadores.length}</b>
              <p className="small muted" style={{ margin: '4px 0 10px' }}>Quem está com este capítulo aberto no momento.</p>
              {!espectadores.length && <p className="small muted">Ninguém por aqui ainda.</p>}
              {espectadores.map((m) => (
                <Link key={m.id} href={`/membros/${m.id}`} target="_blank" className={`membro ${m.invisivel ? 'invis' : ''}`}>
                  <span className={`dot${m.dispositivo ? ' tem-disp' : ''}`}><Avatar perfil={m} /><IconeDispositivo dispositivo={m.dispositivo} /></span>
                  <span style={{ minWidth: 0 }}>
                    <span className="nome">{fixados.includes(m.id) && '📌 '}{m.nome}{m.id === viewer?.id && <span className="muted small"> (você)</span>}{m.invisivel && <span className="tag rascunho">invisível</span>}</span>
                    <span className="sub" style={{ display: 'block' }}>{m.cargo === 'narrador' ? 'Narrador' : ehProt(m.id) ? (m.cargo === 'editor' ? 'Editor · ' : '') + 'Protagonista: ' + cap.protagonistas.filter((p) => p.perfil === m.id).map((p) => p.nome).join(', ') : m.cargo === 'editor' ? rotulosCargo(m).join(' · ') : 'Espectador'}</span>
                  </span>
                </Link>
              ))}
            </div>
          ) : lado === 'wiki' ? <PainelWiki pagina={pagina} abrir={setPagina} paginas={paginas} fichas={fichas} /> : (
            <>
              <div className="row" style={{ gap: 6, marginBottom: 8 }}>
                {naObjecao && <button className="btn" aria-pressed={chat === 'objecao'} onClick={() => setChat('objecao')}>Objeção<Contador itens={naoVistasDe('objecao')} /></button>}
                <button className="btn" aria-pressed={chat === 'sc'} onClick={() => setChat('sc')}>SC<Contador itens={naoVistasDe('sc')} /></button>
                {podeVerSP && <button className="btn" aria-pressed={chat === 'sp'} onClick={() => setChat('sp')}>SP<Contador itens={naoVistasDe('sp')} /></button>}
                {viewer && !encerrado && <button className="btn" aria-pressed={chat === 'privada'} onClick={() => setChat('privada')}>{souNarrador ? 'Privadas' : 'Narrador'}<Contador itens={naoVistasDe('privada')} /></button>}
              </div>
              <div className="small muted" style={{ marginBottom: 8 }}>
                {chat === 'objecao' && 'Chat da Objeção: só os participantes veem. Não entra no capítulo nem na Biblioteca.'}
                {chat === 'sc' && 'Chat do Capítulo: aberto a todos.'}
                {chat === 'sp' && 'Os jogadores, o Narrador e os editores escrevem aqui. Fica visível a todos depois do capítulo.'}
                {chat === 'privada' && (souNarrador ? 'Conversas privadas com os membros.' : 'Só você e o Narrador veem.')}
              </div>
              {chat === 'privada' && souNarrador && (
                <select className="input" value={conversa} onChange={(e) => setConversa(e.target.value)} style={{ marginBottom: 8 }}>
                  <option value="">Escolha a conversa…</option>
                  {[...new Set([...conversas, ...jogadores])].map((id) => { const n = naoVistas.find((i) => i.chave === 'privada:' + id)?.n; return <option key={id} value={id}>{nome(id)}{n ? ` (${n} nova${n > 1 ? 's' : ''})` : ''}</option>; })}
                </select>
              )}
              <div className="lista-com-fim">
              <div className="chat-lista" ref={chatLista} onScroll={rolouChat} style={{ '--zoom': zoom }}>
                {msgsChat.map((m) => m.apagada ? avisoApagada(m, msgsChat) : (
                  <div key={m.id} id={`cm-${m.id}`} data-mid={m.id} className="chat-m">
                    <Avatar perfil={membros[m.autor]} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="small"><b>{nome(m.autor)}</b> <span className="muted">{hora(m.criada_em)}</span> {selosDe(m)}</div>
                      {corpoDe(m)}
                      <div className="m-rodape">{vistosDe(m)}{acoesDe(m)}</div>
                    </div>
                  </div>
                ))}
                {!msgsChat.length && <p className="small muted">Nenhuma mensagem.</p>}
              </div>
              <BotaoFim visivel={longeChat} n={chatNovas} onClick={() => irFim(chatLista.current)} />
              </div>
              {viewer && (chat === 'objecao' ? naObjecao : chat === 'sc' ? !(encerrado && cap.sc_fecha_em && new Date(cap.sc_fecha_em) < new Date(agora)) : chat === 'sp' ? !encerrado && podeVerSP : !encerrado && (!souNarrador || conversa)) ? (
                <>
                {chat === 'sc' && <div className="digitando" style={{ padding: '0 0 4px' }} aria-live="polite">{frase(quemDigita('sc'))}</div>}
                <div className="chat-envio">
                  <Compositor valor={textoChat} setValor={(v) => { setTextoChat(v); if (v && chat === 'sc') avisarDigitando('sc'); }} onEnviar={enviarChat} enterEnvia maxLinhas={5} placeholder="Mensagem…" onImagem={enviarImagemChat} />
                </div>
                </>
              ) : <p className="small muted">{!viewer ? 'Entre na sua conta para comentar.' : chat === 'sc' ? 'O SC deste capítulo foi fechado.' : chat === 'sp' ? (encerrado ? 'O SP fechou com o capítulo.' : 'Só os jogadores, o Narrador e os editores escrevem aqui.') : 'Escolha a conversa.'}</p>}
            </>
          )}
        </aside>
      )}
    </div>
  );
}

function BotaoEdicoes({ ativo, onClick, pendentes }) {
  return <span className="com-contador"><button className="btn" aria-pressed={ativo} onClick={onClick}>Edições</button>{pendentes > 0 && <BalaoEdicoes n={pendentes} onClick={onClick} />}</span>;
}
// Bolinha vermelha com as edições que esperam o Narrador; clicar abre a lista
function BalaoEdicoes({ n, onClick }) {
  const txt = `${n} ${n === 1 ? 'edição' : 'edições'} para aprovar`;
  return (
    <button type="button" className="contador contador-btn" onClick={onClick} aria-label={txt + '. Abrir as edições'}>
      {n > 99 ? '+99' : n}
      <span className="contador-tip" role="tooltip"><span>{txt}</span><span>Clique para ver</span></span>
    </button>
  );
}

function PainelAusencia({ atual, onCancelar, onSalvar }) {
  const [v, setV] = useState(String(atual ?? 30));
  const n = Math.max(0, Math.min(1440, Math.round(Number(v) || 0)));
  return (
    <div className="card painel-sessao">
      <b>Tempo máximo de ausência</b>
      <p className="small" style={{ margin: '6px 0 8px' }}>Depois desse tempo na vez dos jogadores, você pode encerrar a ação deles por ausência. Use <b>0</b> para não ter limite.</p>
      <div className="row" style={{ gap: 6 }}>
        <input className="input" type="number" min={0} max={1440} value={v} onChange={(e) => setV(e.target.value)} style={{ width: 110 }} aria-label="Minutos" /> <span className="small">min</span>
        {[0, 15, 30, 60, 120].map((x) => <button key={x} className="btn" aria-pressed={n === x} onClick={() => setV(String(x))}>{x ? `${x} min` : 'Sem limite'}</button>)}
      </div>
      <div className="row" style={{ marginTop: 10 }}><button className="btn primary" onClick={() => onSalvar(n)}>Salvar</button><button className="btn" onClick={onCancelar}>Cancelar</button></div>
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

function PainelObjecao({ marcada, souNarrador, onCancelar, onLevantar }) {
  const [motivo, setMotivo] = useState('');
  return (
    <div className="card painel-sessao">
      <b>Levantar Objeção</b>
      <p className="small" style={{ margin: '6px 0 8px' }}>A cena para até a Conclusão. {souNarrador ? 'Todos os protagonistas presentes entram no chat da Objeção.' : 'O chat da Objeção fica só entre você e o Narrador.'}</p>
      {marcada ? <div className="small card" style={{ marginBottom: 8 }}><span className="muted">Mensagem marcada:</span> {marcada.texto.slice(0, 220)}{marcada.texto.length > 220 ? '…' : ''}</div> : <p className="small muted" style={{ margin: '0 0 8px' }}>Para marcar uma mensagem, use "⚑ Objeção" embaixo dela (opcional).</p>}
      <textarea className="input" style={{ height: 70, padding: 8 }} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="O que pode ter saído errado? (opcional)" />
      <div className="row" style={{ marginTop: 8 }}><button className="btn primary" onClick={() => onLevantar(motivo)}>Levantar Objeção</button><button className="btn" onClick={onCancelar}>Voltar</button></div>
    </div>
  );
}

function PainelCores({ cap, padrao, cores, onMudar, onFechar }) {
  const itens = [['narrador', 'Narrador', COR_NARRADOR], ...cap.protagonistas.map((p) => ['p:' + p.nome, p.nome, padrao[p.nome] || COR_JOGADOR])];
  return (
    <div className="card painel-sessao">
      <b>Cores das mensagens</b>
      <p className="small muted" style={{ margin: '4px 0 8px' }}>Só você vê as cores que escolher. Ficam salvas na sua conta. "Voltar às cores padrão" usa as cores definidas pelo Narrador.</p>
      <div className="row" style={{ gap: 14 }}>
        {itens.map(([k, n, padrao]) => (
          <label key={k} className="check small"><input type="color" value={cores[k] || padrao} onChange={(e) => onMudar({ ...cores, [k]: e.target.value })} /> {n}</label>
        ))}
      </div>
      <div className="row" style={{ marginTop: 10 }}><button className="btn" onClick={() => onMudar({})}>Voltar às cores padrão</button><button className="btn" onClick={onFechar}>Fechar</button></div>
    </div>
  );
}

function PainelEdicoes({ sb, capitulo, msgs, nome, onDecidir, onFechar }) {
  const [lista, setLista] = useState(null);
  const pend = msgs.filter((m) => m.edicao_pendente).map((m) => m.id).join(',');
  const carregar = useCallback(async () => {
    const ids = msgs.filter((m) => m.edicao_pendente).map((m) => m.id);
    if (!ids.length) { setLista([]); return; }
    const { data } = await sb.from('edicoes').select('*').eq('estado', 'pendente').in('mensagem', ids).order('criada_em');
    setLista(data || []);
  }, [sb, pend]); // eslint-disable-line
  useEffect(() => { carregar(); }, [carregar]);
  const msgDe = (id) => msgs.find((m) => m.id === id);
  return (
    <div className="card painel-sessao" style={{ maxHeight: '50vh', overflowY: 'auto' }}>
      <div className="row" style={{ justifyContent: 'space-between' }}><b>Edições para aprovar</b><button className="btn" onClick={onFechar}>Fechar</button></div>
      {!lista && <p className="small muted">Carregando…</p>}
      {lista && !lista.length && <p className="small muted">Nenhuma edição pendente neste capítulo.</p>}
      {lista?.map((e) => {
        const m = msgDe(e.mensagem); if (!m) return null;
        const d = diferenca(m.texto, e.texto_novo);
        return (
          <div key={e.id} className="edicao">
            <div className="small muted">{nome(e.autor)} · {m.canal === 'cena' ? (m.tipo === 'ap' ? `A.P. de ${m.personagem}` : 'A.N.') : m.canal.toUpperCase()}</div>
            {e.motivo && <div className="small"><b>Motivo:</b> {e.motivo}</div>}
            <div className="lado-a-lado">
              <div><div className="small muted">Antes</div>{d.antes.map((p, i) => <span key={i} className={p.tipo === 'del' ? 'dif-del' : ''}>{p.t}</span>)}</div>
              <div><div className="small muted">Depois</div>{d.depois.map((p, i) => <span key={i} className={p.tipo === 'add' ? 'dif-add' : ''}>{p.t}</span>)}</div>
            </div>
            <div className="row"><button className="btn primary" onClick={async () => { await onDecidir(e.id, true); carregar(); }}>Aprovar</button><button className="btn" onClick={async () => { await onDecidir(e.id, false); carregar(); }}>Recusar</button></div>
          </div>
        );
      })}
    </div>
  );
}

function PainelProtagonistas({ atuais, rpg, jogadores, onCancelar, onSalvar }) {
  const chave = (p) => `${p.perfil}|${p.nome}`;
  const [sel, setSel] = useState(() => new Set(atuais.map(chave)));
  const todos = jogadores.flatMap((j) => j.protagonistas.filter((n) => rpg === 'Gaiden' || !j.rpgs?.[n] || j.rpgs[n] === rpg || atuais.some((a) => a.nome === n)).map((n) => ({ perfil: j.perfil, nome: n, jogador: j.nome })));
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
