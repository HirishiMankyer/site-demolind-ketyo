'use client';
import { useEffect, useRef, useState } from 'react';
import { barradoPeloFiltro } from '../../lib/filtro';
import { clienteNavegador } from '../../lib/supabase/browser';
import { enviarImagem, urlImagem } from '../../lib/imagens';
import { prepararRecuo } from '../../lib/campoTexto';
import { RPGS } from '../../lib/rpgs';
import { faltaSql } from '../../lib/forum';
import Editor from '../sessao/Editor';

function Mini({ src, caminho, onTirar }) {
  const [u, setU] = useState(src || null);
  useEffect(() => { if (!src && caminho) urlImagem(caminho, 'forum').then(setU); }, [src, caminho]);
  return <span className="anexo-chip">{u ? <img src={u} alt="" /> : <span className="img-chat carregando" />}<button type="button" onClick={onTirar} aria-label="Tirar imagem">✕</button></span>;
}

// Abrir (ou editar) um tópico
export default function FormTopico({ secoes, secaoInicial, topico, eu, onPronto, onCancelar }) {
  const [secao, setSecao] = useState(topico?.secao || secaoInicial || secoes[0]?.slug || '');
  const [titulo, setTitulo] = useState(topico?.titulo || '');
  const [texto, setTexto] = useState(topico?.texto || '');
  const [antigas, setAntigas] = useState(topico?.imagens || []);
  const [novas, setNovas] = useState([]);
  const [spoiler, setSpoiler] = useState(!!topico?.spoiler_rpg);
  const [sRpg, setSRpg] = useState(topico?.spoiler_rpg || 'RPG P.S.');
  const [sCap, setSCap] = useState(topico?.spoiler_cap || '');
  const [env, setEnv] = useState(false);
  const [erro, setErro] = useState('');
  const input = useRef(null);
  const total = antigas.length + novas.length;
  const ir = async () => {
    setEnv(true); setErro('');
    const sb = clienteNavegador();
    let subidas = [];
    try {
      subidas = await Promise.all(novas.map((a) => enviarImagem(a.file, `topicos/${eu}`, 'forum')));
      const barrado = await barradoPeloFiltro(sb, 'Fórum (tópico)', titulo, texto);
      if (barrado) throw new Error(barrado);
      const args = { p_titulo: titulo, p_texto: prepararRecuo(texto, false), p_imagens: [...antigas, ...subidas], p_spoiler_rpg: spoiler ? sRpg : null, p_spoiler_cap: spoiler && Number(sCap) ? Number(sCap) : null };
      const { data, error } = topico ? await sb.rpc('editar_topico', { p_id: topico.id, ...args }) : await sb.rpc('criar_topico', { p_secao: secao, ...args });
      if (error) throw new Error(faltaSql(error.message));
      const saiu = (topico?.imagens || []).filter((c) => !antigas.includes(c));
      if (saiu.length) sb.storage.from('forum').remove(saiu);
      novas.forEach((a) => URL.revokeObjectURL(a.url));
      onPronto?.(topico ? topico.id : data);
    } catch (e) {
      if (subidas.length) sb.storage.from('forum').remove(subidas);
      setErro(e.message);
    }
    setEnv(false);
  };
  return (
    <div className="card form forum-form">
      <b>{topico ? 'Editar tópico' : 'Novo tópico'}</b>
      {!topico && <label>Seção<select value={secao} onChange={(e) => setSecao(e.target.value)}>{secoes.map((s) => <option key={s.slug} value={s.slug}>{s.icone} {s.nome}</option>)}</select></label>}
      <label>Título<input className="input" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={140} placeholder="Sobre o que é o tópico?" /></label>
      <label>Texto<Editor valor={texto} setValor={setTexto} onEnviar={ir} linhas={6} placeholder="Escreva aqui. Os termos da wiki viram link sozinhos." /></label>
      <div className="anexos-faixa">
        {antigas.map((c) => <Mini key={c} caminho={c} onTirar={() => setAntigas(antigas.filter((x) => x !== c))} />)}
        {novas.map((a, k) => <Mini key={a.url} src={a.url} onTirar={() => { URL.revokeObjectURL(a.url); setNovas(novas.filter((_, j) => j !== k)); }} />)}
        {total < 5 && <button type="button" className="btn anexo-mais" onClick={() => input.current?.click()}>+ Imagem</button>}
        <span className="small muted">{total}/5</span>
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { const fs = [...e.target.files].filter((f) => f.type.startsWith('image/')).slice(0, 5 - total); setNovas([...novas, ...fs.map((file) => ({ file, url: URL.createObjectURL(file) }))]); e.target.value = ''; }} />
      </div>
      <label className="check small"><input type="checkbox" checked={spoiler} onChange={(e) => setSpoiler(e.target.checked)} /> Tem spoiler (o texto fica borrado até a pessoa escolher ver)</label>
      {spoiler && (
        <div className="row small" style={{ gap: 8, paddingLeft: 26 }}>
          <span>Spoiler do</span>
          <select value={sRpg} onChange={(e) => setSRpg(e.target.value)}>{RPGS.map((r) => <option key={r}>{r}</option>)}</select>
          <span>até o capítulo</span>
          <input className="input" type="number" min={0} value={sCap} onChange={(e) => setSCap(e.target.value)} style={{ width: 90 }} placeholder="nº" />
        </div>
      )}
      {!topico && <p className="small muted" style={{ margin: 0 }}>O tópico aparece para todos depois que a moderação aprovar. Você recebe um aviso quando isso acontecer.</p>}
      {erro && <div className="msg erro">{erro}</div>}
      <div className="row" style={{ gap: 6 }}>
        <button className="btn primary" disabled={env || titulo.trim().length < 3 || !texto.trim()} onClick={ir}>{env ? 'Enviando…' : topico ? 'Salvar' : 'Enviar para aprovação'}</button>
        {onCancelar && <button className="btn" onClick={onCancelar}>Cancelar</button>}
      </div>
    </div>
  );
}
