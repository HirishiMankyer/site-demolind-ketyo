'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFora } from '../../lib/useFora';
import { clienteNavegador } from '../../lib/supabase/browser';
import { ORDENS, quando, textoSpoiler, faltaSql } from '../../lib/forum';
import Avatar from '../Avatar';
import FormTopico from './FormTopico';

const resumo = (t) => String(t || '').replace(/[*_]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 180);

export default function ForumLista({ secoes, eu, narrador, moderador, aceitou, membros, inicial, moderar }) {
  const router = useRouter();
  const sb = useMemo(() => clienteNavegador(), []);
  const [secao, setSecao] = useState(inicial || '');
  const [aba, setAba] = useState(moderar && moderador ? 'pendentes' : 'todos');
  const [ordem, setOrdem] = useState('recentes');
  const [q, setQ] = useState('');
  const [lista, setLista] = useState(null);
  const [reacoes, setReacoes] = useState({});
  const [vistos, setVistos] = useState({});
  const [novo, setNovo] = useState(false);
  const [erro, setErro] = useState('');
  const [verLado, setVerLado] = useState(false); // celular: lista de seções, como no Chat
  const ladoRef = useRef(null), botaoLado = useRef(null);
  useFora(verLado, () => setVerLado(false), ladoRef, botaoLado);
  const irSecao = (s) => { setSecao(s); setVerLado(false); };
  const carregar = useCallback(async () => {
    if (!sb) return;
    const { data, error } = await sb.from('forum_topicos').select('id, secao, autor, titulo, texto, estado, motivo_mod, fixado, fechado, apagado, criado_em, ultima_em, n_comentarios, spoiler_rpg, spoiler_cap, imagens').order('ultima_em', { ascending: false }).limit(500);
    if (error) { setErro(faltaSql(error.message)); setLista([]); return; }
    setLista(data || []);
    const ids = (data || []).map((t) => t.id);
    if (ids.length) {
      const [{ data: rs }, { data: vs }] = await Promise.all([
        sb.from('forum_reacoes').select('alvo').eq('alvo_tipo', 'topico').in('alvo', ids),
        sb.from('forum_vistos').select('topico, ultimo').eq('perfil', eu)
      ]);
      const r = {}; for (const x of rs || []) r[x.alvo] = (r[x.alvo] || 0) + 1; setReacoes(r);
      setVistos(Object.fromEntries((vs || []).map((v) => [v.topico, v.ultimo])));
    }
  }, [sb, eu]);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => {
    if (!sb) return;
    const ch = sb.channel('forum-lista').on('postgres_changes', { event: '*', schema: 'public', table: 'forum_topicos' }, () => carregar()).subscribe();
    return () => { sb.removeChannel(ch); };
  }, [sb, carregar]);

  const nomeSecao = Object.fromEntries(secoes.map((s) => [s.slug, s]));
  const visiveis = (lista || []).filter((t) => !t.apagado || moderador);
  const pendentes = visiveis.filter((t) => t.estado === 'pendente' && !t.apagado);
  const meus = visiveis.filter((t) => t.autor === eu && t.estado !== 'aprovado');
  const base = aba === 'pendentes' ? pendentes : aba === 'meus' ? meus : visiveis.filter((t) => t.estado === 'aprovado' && (!t.apagado || moderador));
  const filtrados = base.filter((t) => (!secao || t.secao === secao) && (!q.trim() || (t.titulo + ' ' + t.texto).toLowerCase().includes(q.trim().toLowerCase())));
  const ordenados = [...filtrados].sort((a, b) => (aba === 'todos' ? b.fixado - a.fixado : 0) || ({
    recentes: () => new Date(b.ultima_em) - new Date(a.ultima_em),
    novos: () => new Date(b.criado_em) - new Date(a.criado_em),
    comentados: () => b.n_comentarios - a.n_comentarios,
    curtidos: () => (reacoes[b.id] || 0) - (reacoes[a.id] || 0)
  }[ordem])());
  const contaSecao = (s) => visiveis.filter((t) => t.estado === 'aprovado' && !t.apagado && t.secao === s).length;
  const podeEscrever = eu && !narrador;

  return (
    <div className="pub-app forum-app">
      <aside ref={ladoRef} className={`pub-lado ${verLado ? 'mostrar' : ''}`} aria-label="Seções">
        <div className="chat-lado-tit">Fórum</div>
        <button className={`chat-item ${!secao ? 'on' : ''}`} onClick={() => irSecao('')}><span>🗂 Todas as seções</span></button>
        {secoes.map((s) => <button key={s.slug} className={`chat-item ${secao === s.slug ? 'on' : ''}`} onClick={() => irSecao(s.slug)} title={s.descr || ''}><span>{s.icone} {s.nome}</span>{contaSecao(s.slug) > 0 && <small className="muted">{contaSecao(s.slug)}</small>}</button>)}
        <div style={{ flex: 1 }} />
        <Link className="chat-item" href="/forum/regras"><span>📜 Regras do Fórum</span></Link>
      </aside>
      <main className="pub-main">
        <header className="pub-cab">
          <button ref={botaoLado} className="btn btn-ico so-estreito pub-menu" onClick={() => setVerLado(!verLado)} aria-label="Seções">☰</button>
          <div style={{ minWidth: 0, flex: 1 }}>
            <h1 className="pub-h1">{secao ? `${nomeSecao[secao]?.icone} ${nomeSecao[secao]?.nome}` : '🗂 Fórum'}</h1>
            <div className="small muted">{secao ? nomeSecao[secao]?.descr : 'Tópicos dos membros sobre o universo, os capítulos e o que mais quiserem.'}</div>
          </div>
          {podeEscrever && !novo && (aceitou ? <button className="btn primary" onClick={() => setNovo(true)}>＋ Novo tópico</button> : <Link className="btn primary" href="/forum/regras?para=novo">＋ Novo tópico</Link>)}
        </header>
        {novo && <FormTopico secoes={secoes} secaoInicial={secao} eu={eu} onCancelar={() => setNovo(false)} onPronto={() => { setNovo(false); setAba('meus'); carregar(); }} />}
        <div className="row forum-filtros" style={{ gap: 6 }}>
          <button className="btn" aria-pressed={aba === 'todos'} onClick={() => setAba('todos')}>Tópicos</button>
          {meus.length > 0 && <button className="btn" aria-pressed={aba === 'meus'} onClick={() => setAba('meus')}>Meus esperando ou recusados · {meus.length}</button>}
          {moderador && <button className="btn com-contador" aria-pressed={aba === 'pendentes'} onClick={() => setAba('pendentes')}>Esperando aprovação{pendentes.length > 0 && <span className="contador">{pendentes.length}</span>}</button>}
          <span style={{ flex: 1 }} />
          <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Buscar nos tópicos" style={{ width: 200 }} />
          <select className="input forum-ordem" value={ordem} onChange={(e) => setOrdem(e.target.value)} aria-label="Ordem">{ORDENS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
        </div>
        {erro && <div className="msg erro">{erro}</div>}
        {!lista && <p className="small muted">Carregando…</p>}
        {lista && !ordenados.length && <div className="card small muted">{aba === 'pendentes' ? 'Nenhum tópico esperando aprovação.' : q ? 'Nada encontrado.' : 'Nenhum tópico aqui ainda.'}</div>}
        <div className="forum-lista">
          {ordenados.map((t) => {
            const m = membros[t.autor];
            const novoP = t.estado === 'aprovado' && t.autor !== eu && !(t.id in vistos);
            const sp = textoSpoiler(t);
            return (
              <Link key={t.id} href={`/forum/${t.id}`} className={`forum-item ${t.fixado ? 'fixado' : ''} ${t.apagado ? 'apagado' : ''}`}>
                <Avatar perfil={m || { nome: '?' }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="forum-titulo">
                    {t.fixado && <span title="Fixado">📌</span>}{t.fechado && <span title="Fechado">🔒</span>}
                    <b>{t.titulo}</b>
                    {novoP && <span className="tag tag-vivo">novo</span>}
                    {t.estado === 'pendente' && <span className="tag oculta">esperando aprovação</span>}
                    {t.estado === 'recusado' && <span className="tag oculta">recusado</span>}
                    {t.apagado && <span className="tag oculta">apagado</span>}
                  </div>
                  <div className="small muted">{m?.nome || 'Membro removido'} · {!secao && <>{nomeSecao[t.secao]?.icone} {nomeSecao[t.secao]?.nome} · </>}{quando(t.criado_em)}{t.imagens?.length ? ` · 🖼 ${t.imagens.length}` : ''}</div>
                  <div className="small forum-resumo">{sp ? <i className="muted">⚠ {sp}</i> : resumo(t.texto)}</div>
                  {t.estado === 'recusado' && t.motivo_mod && <div className="small" style={{ color: '#dc2626' }}>Motivo: {t.motivo_mod}</div>}
                </div>
                <div className="forum-numeros small muted">
                  <span title="Comentários">💬 {t.n_comentarios}</span>
                  <span title="Reações">👍 {reacoes[t.id] || 0}</span>
                  {t.id in vistos && t.n_comentarios > 0 && <span className="small">ativo {quando(t.ultima_em)}</span>}
                </div>
              </Link>
            );
          })}
        </div>
        {narrador && <p className="small muted" style={{ marginTop: 14 }}>Você modera o Fórum: aprova, recusa, fixa, fecha, move e apaga tópicos. Os tópicos e comentários são dos membros.</p>}
      </main>
    </div>
  );
}
