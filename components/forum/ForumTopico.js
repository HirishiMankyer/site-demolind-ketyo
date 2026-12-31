'use client';
import Link from 'next/link';
import { barradoPeloFiltro } from '../../lib/filtro';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { clienteNavegador } from '../../lib/supabase/browser';
import { montarLinker } from '../../lib/fmt';
import { prepararRecuo } from '../../lib/campoTexto';
import { rotulosCargo } from '../../lib/cargos';
import { quando, textoSpoiler, faltaSql } from '../../lib/forum';
import Avatar from '../Avatar';
import Texto from '../sessao/Texto';
import Editor from '../sessao/Editor';
import BotaoDenunciar from '../BotaoDenunciar';
import Reacoes from './Reacoes';
import Spoiler from './Spoiler';
import ImagensTopico from './ImagensTopico';
import FormTopico from './FormTopico';

function Caixa({ inicial = '', botao, onEnviar, onCancelar, placeholder, autoFocus }) {
  const [t, setT] = useState(inicial);
  const [env, setEnv] = useState(false);
  const ir = async () => { if (!t.trim()) return; setEnv(true); const ok = await onEnviar(prepararRecuo(t, false)); setEnv(false); if (ok) setT(''); };
  return (
    <div className="com-caixa">
      <Editor valor={t} setValor={setT} onEnviar={ir} placeholder={placeholder} linhas={t.split('\n').length > 2 ? 4 : 2} autoFocus={autoFocus} />
      <div className="row" style={{ gap: 6 }}>
        <button className="btn primary" disabled={env || !t.trim()} onClick={ir}>{env ? 'Enviando…' : botao}</button>
        {onCancelar && <button className="btn" onClick={onCancelar}>Cancelar</button>}
      </div>
    </div>
  );
}

function Nome({ m }) {
  if (!m) return <b>Membro removido</b>;
  return <><Link className="com-nome" href={`/membros/${m.id}`}>{m.nome}</Link>{rotulosCargo(m).filter((r) => r !== 'Leitor').map((r) => <span key={r} className="tag cargo">{r}</span>)}</>;
}

export default function ForumTopico({ inicial, secoes, eu, narrador, moderador, aceitou, membros, termos }) {
  const router = useRouter();
  const sb = useMemo(() => clienteNavegador(), []);
  const linker = useMemo(() => montarLinker(termos), [termos]);
  const [t, setT] = useState(inicial);
  const [coms, setComs] = useState(null);
  const [reacoes, setReacoes] = useState([]);
  const [seguindo, setSeguindo] = useState(false);
  const [respondendo, setRespondendo] = useState(null);
  const [editando, setEditando] = useState(null);
  const [editTopico, setEditTopico] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');
  const nomes = Object.fromEntries(Object.entries(membros).map(([k, m]) => [k, m.nome]));
  const secao = secoes.find((s) => s.slug === t.secao);
  const podeEscrever = eu && !narrador && aceitou;
  const aberto = t.estado === 'aprovado' && !t.apagado;

  const carregar = useCallback(async () => {
    if (!sb) return;
    const [{ data: tt }, { data: cs, error }, { data: seg }] = await Promise.all([
      sb.from('forum_topicos').select('*').eq('id', inicial.id).maybeSingle(),
      sb.from('forum_comentarios').select('*').eq('topico', inicial.id).order('id'),
      sb.from('forum_seguindo').select('topico').eq('topico', inicial.id).eq('perfil', eu).maybeSingle()
    ]);
    if (error) { setErro(faltaSql(error.message)); return; }
    if (tt) setT(tt);
    setComs(cs || []); setSeguindo(!!seg);
    const ids = (cs || []).map((c) => c.id);
    const [{ data: r1 }, { data: r2 }] = await Promise.all([
      sb.from('forum_reacoes').select('alvo_tipo, alvo, perfil, emoji').eq('alvo_tipo', 'topico').eq('alvo', inicial.id),
      ids.length ? sb.from('forum_reacoes').select('alvo_tipo, alvo, perfil, emoji').eq('alvo_tipo', 'comentario').in('alvo', ids) : { data: [] }
    ]);
    setReacoes([...(r1 || []), ...(r2 || [])]);
  }, [sb, inicial.id, eu]);
  useEffect(() => { carregar(); sb?.rpc('ver_topico', { p_topico: inicial.id }).then(() => window.dispatchEvent(new Event('dk-forum-lido'))); }, [carregar]); // eslint-disable-line
  useEffect(() => {
    if (!sb) return;
    const ch = sb.channel('forum-topico-' + inicial.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'forum_comentarios', filter: `topico=eq.${inicial.id}` }, () => { carregar(); sb.rpc('ver_topico', { p_topico: inicial.id }); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'forum_reacoes' }, () => carregar())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'forum_topicos', filter: `id=eq.${inicial.id}` }, () => carregar())
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [sb, inicial.id, carregar]);
  useEffect(() => { if (coms && location.hash.startsWith('#fc-')) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'center' }); }, [coms]);

  const rpc = async (f, args) => {
    if (['comentar_forum', 'editar_comentario_forum'].includes(f)) {
      const barrado = await barradoPeloFiltro(sb, 'Fórum (comentário)', args.p_texto);
      if (barrado) { setErro(barrado); return false; }
    }
    const { error } = await sb.rpc(f, args);
    if (error) { setErro(faltaSql(error.message)); return false; }
    setErro(''); await carregar(); return true;
  };
  const reagir = (tipo, alvo) => (emoji) => rpc('reagir_forum', { p_tipo: tipo, p_alvo: alvo, p_emoji: emoji });
  const reacoesDe = (tipo, alvo) => reacoes.filter((r) => r.alvo_tipo === tipo && r.alvo === alvo);
  const moderar = async (acao, valor, pergunta) => { if (pergunta && !confirm(pergunta)) return; if (await rpc('moderar_topico', { p_id: t.id, p_acao: acao, p_valor: valor ?? null })) setMotivo(''); };
  const filhos = useMemo(() => { const m = {}; for (const c of coms || []) (m[c.pai || 0] ||= []).push(c); return m; }, [coms]);
  const total = (coms || []).filter((c) => !c.apagado).length;

  const comentario = (c, nivel) => {
    const m = membros[c.autor];
    return (
      <div key={c.id} id={`fc-${c.id}`} className={`com ${nivel ? 'resp' : ''}`}>
        {c.apagado ? <div className="small muted">{moderador ? <>Comentário apagado · <button className="link-btn" onClick={() => rpc('apagar_comentario_forum', { p_id: c.id, p_apagar: false })}>Restaurar</button></> : 'Comentário apagado.'}</div> : <>
          <div className="com-cab">
            <Avatar perfil={m || { nome: '?' }} />
            <div style={{ minWidth: 0 }}><Nome m={m} /><span className="small muted"> · {quando(c.criado_em)}{c.editado_em ? ' · editado' : ''}</span></div>
          </div>
          {editando === c.id
            ? <Caixa inicial={c.texto} botao="Salvar" autoFocus onCancelar={() => setEditando(null)} onEnviar={async (txt) => { const ok = await rpc('editar_comentario_forum', { p_id: c.id, p_texto: txt }); if (ok) setEditando(null); return ok; }} />
            : <div className="com-texto"><Texto texto={c.texto} linker={linker} /></div>}
          {editando !== c.id && (
            <div className="com-acoes">
              <Reacoes lista={reacoesDe('comentario', c.id)} eu={eu} nomes={nomes} onReagir={reagir('comentario', c.id)} desligado={!eu || !aberto} />
              {podeEscrever && aberto && (!t.fechado || moderador) && <button className="link-btn" onClick={() => setRespondendo(respondendo === c.id ? null : c.id)}>Responder</button>}
              {c.autor === eu && <button className="link-btn" onClick={() => setEditando(c.id)}>Editar</button>}
              {(c.autor === eu || moderador) && <button className="link-btn" onClick={() => confirm('Apagar este comentário?') && rpc('apagar_comentario_forum', { p_id: c.id, p_apagar: true })}>Apagar</button>}
              {eu && c.autor !== eu && <BotaoDenunciar tipo="forum_comentario" alvo={c.id} />}
            </div>
          )}
        </>}
        {respondendo === c.id && <Caixa botao="Responder" autoFocus placeholder={`Responder ${m?.nome || ''}… (use @nome para citar)`} onCancelar={() => setRespondendo(null)}
          onEnviar={async (txt) => { const ok = await rpc('comentar_forum', { p_topico: t.id, p_pai: c.id, p_texto: txt }); if (ok) setRespondendo(null); return ok; }} />}
        {filhos[c.id]?.length > 0 && <div className={nivel < 3 ? 'com-filhos' : ''}>{filhos[c.id].map((f) => comentario(f, nivel + 1))}</div>}
      </div>
    );
  };

  const autor = membros[t.autor];
  return (
    <div className="wrap" style={{ maxWidth: 860 }}>
      <div className="small muted"><Link href="/forum">Fórum</Link> › <Link href={`/forum?secao=${t.secao}`}>{secao?.icone} {secao?.nome}</Link></div>

      {moderador && (t.estado !== 'aprovado' || t.apagado) && (
        <div className="aviso-equipe" style={{ marginTop: 10 }}>
          {t.apagado ? <>Este tópico foi <b>apagado</b>. Só a moderação vê. <button className="btn" onClick={() => moderar('restaurar')}>Restaurar</button></> : t.estado === 'pendente' ? (
            <div style={{ display: 'grid', gap: 8 }}>
              <span><b>Esperando aprovação.</b> Só o autor e a moderação veem este tópico.</span>
              <div className="row" style={{ gap: 6 }}>
                <button className="btn primary" onClick={() => moderar('aprovar')}>✅ Aprovar</button>
                <input className="input" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} placeholder="Motivo da recusa (o autor vê)" style={{ flex: 1, minWidth: 180 }} />
                <button className="btn danger" onClick={() => moderar('recusar', motivo, 'Recusar este tópico? O autor pode editar e enviar de novo.')}>Recusar</button>
              </div>
            </div>
          ) : <>Este tópico foi <b>recusado</b>{t.motivo_mod ? ` (${t.motivo_mod})` : ''}. <button className="btn" onClick={() => moderar('aprovar')}>Aprovar mesmo assim</button></>}
        </div>
      )}
      {!moderador && t.autor === eu && t.estado !== 'aprovado' && (
        <div className="aviso-equipe" style={{ marginTop: 10 }}>{t.estado === 'pendente' ? '⏳ Seu tópico está esperando a moderação. Só você e a moderação o veem por enquanto.' : <>Seu tópico não foi aprovado{t.motivo_mod ? `: ${t.motivo_mod}` : '.'} Edite e salve para enviar de novo.</>}</div>
      )}

      {editTopico ? <div style={{ marginTop: 12 }}><FormTopico secoes={secoes} topico={t} eu={eu} onCancelar={() => setEditTopico(false)} onPronto={() => { setEditTopico(false); carregar(); }} /></div> : (
        <article className="card forum-topico" style={{ marginTop: 12 }}>
          <h1 style={{ fontSize: 24, margin: '0 0 8px' }}>{t.fixado && '📌 '}{t.fechado && '🔒 '}{t.titulo}</h1>
          <div className="com-cab" style={{ marginBottom: 10 }}>
            <Avatar perfil={autor || { nome: '?' }} />
            <div style={{ minWidth: 0 }}><Nome m={autor} /><span className="small muted"> · {quando(t.criado_em)}{t.editado_em ? ' · editado' : ''}</span></div>
          </div>
          <Spoiler aviso={textoSpoiler(t)}>
            <div className="pub-texto"><Texto texto={t.texto} linker={linker} /></div>
            <ImagensTopico caminhos={t.imagens || []} />
          </Spoiler>
          <div className="com-acoes" style={{ marginTop: 12 }}>
            <Reacoes lista={reacoesDe('topico', t.id)} eu={eu} nomes={nomes} onReagir={reagir('topico', t.id)} desligado={!eu || !aberto} />
            {aberto && eu && <button className="link-btn" onClick={() => rpc('seguir_topico', { p_topico: t.id, p_seguir: !seguindo })}>{seguindo ? '🔕 Deixar de seguir' : '🔔 Seguir'}</button>}
            {t.autor === eu && !t.apagado && <button className="link-btn" onClick={() => setEditTopico(true)}>Editar</button>}
            {t.autor === eu && !t.apagado && !moderador && <button className="link-btn" onClick={async () => { if (confirm('Apagar o seu tópico?') && await rpc('apagar_meu_topico', { p_id: t.id })) router.push('/forum'); }}>Apagar</button>}
            {eu && t.autor !== eu && aberto && <BotaoDenunciar tipo="forum_topico" alvo={t.id} />}
          </div>
          {moderador && aberto && (
            <div className="row forum-mod" style={{ gap: 6 }}>
              <span className="small muted">Moderação:</span>
              <button className="btn" onClick={() => moderar('fixar')}>{t.fixado ? 'Desafixar' : '📌 Fixar'}</button>
              <button className="btn" onClick={() => moderar('fechar', null, t.fechado ? null : 'Fechar o tópico? Ninguém mais vai poder comentar.')}>{t.fechado ? 'Reabrir' : '🔒 Fechar'}</button>
              <select value={t.secao} onChange={(e) => moderar('mover', e.target.value, `Mover para "${secoes.find((s) => s.slug === e.target.value)?.nome}"?`)} aria-label="Mover de seção">{secoes.map((s) => <option key={s.slug} value={s.slug}>Mover: {s.icone} {s.nome}</option>)}</select>
              <button className="btn danger" onClick={async () => { const m = prompt('Apagar o tópico? Escreva o motivo (o autor recebe):', ''); if (m !== null) await moderar('apagar', m); }}>Apagar</button>
            </div>
          )}
        </article>
      )}

      {erro && <div className="msg erro" style={{ marginTop: 10 }}>{erro}</div>}

      {aberto && (
        <section className="card comentarios" style={{ marginTop: 18 }} aria-label="Comentários">
          <h2 style={{ fontSize: 17, margin: 0 }}>💬 Comentários {coms ? `· ${total}` : ''}</h2>
          {t.fechado && <p className="small muted" style={{ margin: 0 }}>🔒 Tópico fechado pela moderação: não aceita comentários novos.</p>}
          {!t.fechado && podeEscrever && <Caixa botao="Comentar" placeholder="Escreva um comentário… (use @nome para citar alguém; Ctrl+Enter envia)" onEnviar={(txt) => rpc('comentar_forum', { p_topico: t.id, p_pai: null, p_texto: txt })} />}
          {!t.fechado && eu && !narrador && !aceitou && <p className="small" style={{ margin: 0 }}>Para comentar, leia e aceite as <Link className="wl" href={`/forum/regras?para=${t.id}`}>regras do Fórum</Link>.</p>}
          {coms && !coms.length && <p className="small muted" style={{ margin: 0 }}>Nenhum comentário ainda.</p>}
          <div style={{ display: 'grid', gap: 14 }}>{(filhos[0] || []).map((c) => comentario(c, 0))}</div>
        </section>
      )}
    </div>
  );
}
