'use client';
import Link from 'next/link';
import { barradoPeloFiltro } from '../lib/filtro';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { clienteNavegador } from '../lib/supabase/browser';
import Avatar from './Avatar';
import Texto from './sessao/Texto';
import { rotulosCargo } from '../lib/cargos';
import BotaoDenunciar from './BotaoDenunciar';
import AvisoApagada from './AvisoApagada';
import SeloEditada, { CampoMotivo } from './SeloEditada';
import Editor from './sessao/Editor';
import { prepararRecuo } from '../lib/campoTexto';
import { useDispensadas } from '../lib/dispensadas';

const CARGOS = { narrador: 'Narrador', editor: 'Editor', jogador: 'Jogador', leitor: 'Leitor' };
const quando = (d) => {
  const m = Math.round((Date.now() - new Date(d)) / 60000);
  if (m < 1) return 'agora'; if (m < 60) return `há ${m} min`; if (m < 1440) return `há ${Math.round(m / 60)} h`;
  return new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

function Caixa({ inicial = '', botao, onEnviar, onCancelar, placeholder, autoFocus, comMotivo = false }) {
  const [t, setT] = useState(inicial);
  const [motivo, setMotivo] = useState('');
  const [env, setEnv] = useState(false);
  const ir = async () => { if (!t.trim()) return; setEnv(true); const ok = await onEnviar(prepararRecuo(t, false), motivo); setEnv(false); if (ok) { setT(''); setMotivo(''); } };
  return (
    <div className="com-caixa">
      <Editor valor={t} setValor={setT} onEnviar={ir} placeholder={placeholder} linhas={t.split('\n').length > 2 ? 4 : 2} autoFocus={autoFocus} />
      {comMotivo && <CampoMotivo valor={motivo} setValor={setMotivo} />}
      <div className="row" style={{ gap: 6 }}>
        <button className="btn primary" disabled={env || !t.trim()} onClick={ir}>{env ? 'Enviando…' : botao}</button>
        {onCancelar && <button className="btn" onClick={onCancelar}>Cancelar</button>}
      </div>
    </div>
  );
}

// Comentários com respostas (wiki ou capítulo da Biblioteca).
export default function Comentarios({ tipo, alvo, eu, equipe }) {
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState('');
  const [respondendo, setRespondendo] = useState(null);
  const [editando, setEditando] = useState(null);
  const [ordem, setOrdem] = useState('antigos');
  const sb = useMemo(() => clienteNavegador(), []);
  const carregar = useCallback(async () => {
    if (!sb) return;
    const { data, error } = await sb.from('comentarios').select('id, pai, texto, criado_em, editado_em, edit_motivo, apagado, apagado_por, apagado_em, autor, perfil:perfis!comentarios_autor_fkey(id, nome, foto_url, cargo, protagonistas), apagador:perfis!comentarios_apagado_por_fkey(nome)').eq('alvo_tipo', tipo).eq('alvo', String(alvo)).order('criado_em');
    if (error) setErro(/comentarios/.test(error.message) ? 'Os comentários ainda não foram ativados (falta rodar o comentarios.sql).' : error.message);
    else setLista(data || []);
  }, [sb, tipo, alvo]);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => {
    if (lista && location.hash.startsWith('#comentario-')) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'center' });
  }, [lista]);
  const rpc = async (f, args) => {
    if (['comentar', 'editar_comentario'].includes(f)) {
      const barrado = await barradoPeloFiltro(sb, 'Comentários', args.p_texto);
      if (barrado) { setErro(barrado); return false; }
    }
    const { error } = await sb.rpc(f, args);
    if (error) { setErro(error.message); return false; }
    setErro(''); await carregar(); return true;
  };
  const filhos = useMemo(() => {
    const m = {}; for (const c of lista || []) (m[c.pai || 0] ||= []).push(c);
    if (ordem === 'novos' && m[0]) m[0] = [...m[0]].reverse();
    return m;
  }, [lista, ordem]);
  const total = (lista || []).filter((c) => !c.apagado).length;
  const [disp, dispensar, ocultoCom] = useDispensadas('comentario', equipe);
  const apagadosVis = (lista || []).filter((c) => c.apagado && equipe && !ocultoCom(c.id)).map((c) => c.id);

  const um = (c, nivel) => c.apagado ? (
    // apagado: some para todos; a equipe vê um aviso. As respostas continuam no lugar.
    <div key={c.id} id={`comentario-${c.id}`} className={nivel ? 'com resp' : ''}>
      {equipe && !ocultoCom(c.id) && <AvisoApagada oque="Comentário" de={c.perfil?.nome} por={c.apagador?.nome || (c.apagado_por ? 'equipe' : null)} em={c.apagado_em} onOcultar={() => dispensar(c.id)} onOcultarTodos={() => dispensar(apagadosVis)} total={apagadosVis.length} />}
      {filhos[c.id]?.length > 0 && <div style={{ display: 'grid', gap: 14 }}>{filhos[c.id].map((f) => um(f, nivel))}</div>}
    </div>
  ) : (
    <div key={c.id} id={`comentario-${c.id}`} className={`com ${nivel ? 'resp' : ''}`}>
      <div className="com-cab">
        {c.apagado ? <span className="avatar" style={{ width: 30, height: 30 }} /> : <Avatar perfil={c.perfil || { nome: '?' }} />}
        <div style={{ minWidth: 0 }}>
          {c.apagado ? <span className="muted small">comentário apagado</span> : <>
            {c.perfil ? <Link className="com-nome" href={`/membros/${c.perfil.id}`}>{c.perfil.nome}</Link> : <b>Membro removido</b>}
            {rotulosCargo(c.perfil).filter((r) => r !== 'Leitor').map((r) => <span key={r} className="tag cargo">{r}</span>)}
            <span className="small muted"> · {quando(c.criado_em)}</span>{c.editado_em && <SeloEditada palavra="editado" em={c.editado_em} motivo={c.edit_motivo} />}
          </>}
        </div>
      </div>
      {!c.apagado && (editando === c.id
        ? <Caixa inicial={c.texto} botao="Salvar" autoFocus comMotivo onCancelar={() => setEditando(null)} onEnviar={async (t, motivo) => { const ok = await rpc('editar_comentario', { p_id: c.id, p_texto: t, p_motivo: motivo || null }); if (ok) setEditando(null); return ok; }} />
        : <div className="com-texto"><Texto texto={c.texto} semLinks /></div>)}
      {!c.apagado && editando !== c.id && (
        <div className="com-acoes">
          <button className="link-btn" onClick={() => setRespondendo(respondendo === c.id ? null : c.id)}>Responder</button>
          {c.autor === eu && <button className="link-btn" onClick={() => setEditando(c.id)}>Editar</button>}
          {(c.autor === eu || equipe) && <button className="link-btn" onClick={() => confirm('Apagar este comentário?') && rpc('apagar_comentario', { p_id: c.id })}>Apagar</button>}
          {eu && c.autor !== eu && <BotaoDenunciar tipo="comentario" alvo={c.id} />}
        </div>
      )}
      {respondendo === c.id && <Caixa botao="Responder" autoFocus placeholder={`Responder ${c.perfil?.nome || ''}…`} onCancelar={() => setRespondendo(null)} onEnviar={async (t) => { const ok = await rpc('comentar', { p_tipo: tipo, p_alvo: String(alvo), p_pai: c.id, p_texto: t }); if (ok) setRespondendo(null); return ok; }} />}
      {filhos[c.id]?.length > 0 && <div className={nivel < 3 ? 'com-filhos' : ''}>{filhos[c.id].map((f) => um(f, nivel + 1))}</div>}
    </div>
  );

  return (
    <section className="card comentarios" style={{ marginTop: 24 }} aria-label="Comentários">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ fontSize: 17, margin: 0 }}>💬 Comentários {lista ? `· ${total}` : ''}</h2>
        {total > 1 && <select value={ordem} onChange={(e) => setOrdem(e.target.value)} aria-label="Ordem"><option value="antigos">Mais antigos primeiro</option><option value="novos">Mais novos primeiro</option></select>}
      </div>
      {eu && <Caixa botao="Comentar" placeholder="Escreva um comentário… (Ctrl+Enter envia)" onEnviar={(t) => rpc('comentar', { p_tipo: tipo, p_alvo: String(alvo), p_pai: null, p_texto: t })} />}
      {erro && <div className="msg erro">{erro}</div>}
      {lista && !lista.length && <p className="small muted" style={{ margin: 0 }}>Nenhum comentário ainda. Seja o primeiro!</p>}
      {!lista && !erro && <p className="small muted" style={{ margin: 0 }}>Carregando…</p>}
      <div style={{ display: 'grid', gap: 14 }}>{(filhos[0] || []).map((c) => um(c, 0))}</div>
    </section>
  );
}
