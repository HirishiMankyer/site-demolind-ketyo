'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clienteNavegador } from '../lib/supabase/browser';
import { useFora } from '../lib/useFora';
import { CANAIS, CANAIS_DOCX } from '../lib/publicacoes';
import { montarLinker, comLinks, trechos } from '../lib/fmt';
import { ultimoVisivel } from '../lib/rolagem';
import { fmtContagem } from '../lib/contagem';
import { prepararRecuo } from '../lib/campoTexto';
import Texto from './sessao/Texto';
import Editor from './sessao/Editor';
import SeloEditada, { CampoMotivo } from './SeloEditada';

const TZ = 'America/Sao_Paulo';
const quando = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const paraLocal = (iso) => { if (!iso) return ''; const d = new Date(new Date(iso).getTime() - 3 * 3600e3); return d.toISOString().slice(0, 16); };
const deLocal = (v) => (v ? new Date(v + ':00-03:00').toISOString() : '');
const aberta = (p) => p.canal === 'enquetes' && !p.encerrada_em && (!p.fecha_em || new Date(p.fecha_em) > new Date());

// Texto com links da wiki (com a opção de esconder os links)
function TextoLinks({ texto, linker, semLinks }) { return <Texto texto={texto} linker={linker} semLinks={semLinks} />; }
function Linkado({ texto, linker, semLinks }) {
  return comLinks(trechos(texto || ''), semLinks ? null : linker).map((r, i) => (r.link ? <Link key={i} className="wl" href={`/wiki/${r.link}`}>{r.t}</Link> : <span key={i}>{r.t}</span>));
}

export default function Publicacoes({ aba, inicial, eu, equipe, narrador, membros, termos }) {
  const canais = CANAIS[aba];
  const sb = useMemo(() => clienteNavegador(), []);
  const [canal, setCanal] = useState(canais.some((c) => c.k === inicial) ? inicial : canais[0].k);
  const [lista, setLista] = useState({});
  const [opcoes, setOpcoes] = useState({});
  const [votos, setVotos] = useState({});
  const [naoLidas, setNaoLidas] = useState({});
  const [form, setForm] = useState(null); // { id?, ...campos }
  const [erro, setErro] = useState('');
  const [semLinks, setSemLinks] = useState(false);
  const [verLado, setVerLado] = useState(false); // celular: lista de canais, como no Chat
  const ladoRef = useRef(null), botaoLado = useRef(null);
  useFora(verLado, () => setVerLado(false), ladoRef, botaoLado);
  const listaRef = useRef(null);
  const visto = useRef({});
  const linker = useMemo(() => montarLinker(termos), [termos]);
  const info = canais.find((c) => c.k === canal);
  useEffect(() => { try { setSemLinks(localStorage.getItem('dk-sem-links-' + aba) === '1'); } catch {} }, [aba]);
  const trocarLinks = () => { setSemLinks((v) => { try { localStorage.setItem('dk-sem-links-' + aba, v ? '0' : '1'); } catch {} return !v; }); };

  const carregar = useCallback(async (c) => {
    if (!sb) return;
    const { data, error } = await sb.from('publicacoes').select('*').eq('canal', c).order('id', { ascending: false }).limit(150);
    if (error) { setErro(/publicacoes/.test(error.message) ? 'Falta rodar o noticias-extras.sql no Supabase.' : error.message); return; }
    setLista((l) => ({ ...l, [c]: data || [] }));
    if (c === 'enquetes' && data?.length) {
      const ids = data.map((p) => p.id);
      const [{ data: ops }, { data: vs }] = await Promise.all([
        sb.from('enquete_opcoes').select('*').in('publicacao', ids).order('id'),
        sb.from('enquete_votos').select('publicacao, opcao, perfil').in('publicacao', ids)
      ]);
      const o = {}, v = {};
      for (const x of ops || []) (o[x.publicacao] ||= []).push(x);
      for (const x of vs || []) (v[x.publicacao] ||= []).push(x);
      setOpcoes(o); setVotos(v);
    }
  }, [sb]);
  const contar = useCallback(async () => {
    if (!sb) return;
    const { data } = await sb.rpc('publicacoes_nao_lidas');
    if (data) setNaoLidas(Object.fromEntries(data.map((x) => [x.canal, x.n])));
  }, [sb]);
  useEffect(() => { carregar(canal); setForm(null); setErro(''); window.history.replaceState(null, '', `/${aba}?canal=${canal}`); }, [canal]); // eslint-disable-line
  useEffect(() => { contar(); }, [contar]);
  useEffect(() => {
    if (!sb) return;
    let t;
    const recarregar = () => { clearTimeout(t); t = setTimeout(() => { carregar(canalRef.current); contar(); }, 400); };
    const c = sb.channel('publicacoes-' + aba)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'publicacoes' }, recarregar)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'enquete_opcoes' }, recarregar)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'enquete_votos' }, recarregar)
      .subscribe();
    return () => { clearTimeout(t); sb.removeChannel(c); };
  }, [sb]); // eslint-disable-line
  const canalRef = useRef(canal); canalRef.current = canal;
  // conta como lido o que apareceu na tela
  useEffect(() => {
    const t = setInterval(async () => {
      if (!sb || document.visibilityState !== 'visible') return;
      const ate = ultimoVisivel(listaRef.current);
      const c = canalRef.current;
      if (!ate || ate <= (visto.current[c] || 0)) return;
      visto.current[c] = ate;
      const { error } = await sb.rpc('marcar_publicacoes_lidas', { p_canal: c, p_ate: ate });
      if (!error) { contar(); window.dispatchEvent(new Event('dk-pub-lido')); }
    }, 1500);
    return () => clearInterval(t);
  }, [sb, contar]);
  // veio de um aviso (#p-ID): rola até a publicação
  useEffect(() => {
    const id = window.location.hash.replace('#p-', ''); if (!id || !lista[canal]) return;
    setTimeout(() => { const el = document.getElementById('p-' + id); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('achado'); } }, 200);
  }, [lista[canal]]); // eslint-disable-line

  const rpc = async (nome, args) => { setErro(''); const { data, error } = await sb.rpc(nome, args); if (error) { setErro(error.message); return null; } return data ?? true; };
  const atuais = lista[canal] || [];
  const proximoNumero = (pers) => 1 + Math.max(0, ...atuais.filter((p) => !p.apagada && (canal !== 'comentarios' || (p.personagem || '').toLowerCase() === String(pers || '').toLowerCase())).map((p) => p.numero || 0));
  const novo = () => setForm({ titulo: '', texto: '', numero: canal === 'comentarios' ? '' : String(proximoNumero()), personagem: '', tema: '', opcoes: '', multipla: false, aceita_sugestoes: false, fecha_em: '', arquivo: null });
  const editar = (p) => setForm({ id: p.id, titulo: p.titulo, texto: p.texto, numero: p.numero ? String(p.numero) : '', personagem: p.personagem || '', tema: p.tema || '', multipla: p.multipla, aceita_sugestoes: p.aceita_sugestoes, fecha_em: paraLocal(p.fecha_em), motivo: '' });

  const salvar = async () => {
    const f = form;
    if (canal === 'comentarios' && (!f.personagem.trim() || !f.tema.trim())) return setErro('Escreva o personagem e o tema.');
    if (['curiosidades', 'comentarios', 'sbs'].includes(canal) && !f.numero) return setErro('Escreva o número.');
    if (!['comentarios'].includes(canal) && !f.titulo.trim()) return setErro(canal === 'enquetes' ? 'Escreva a pergunta da enquete.' : 'Escreva o título.');
    const dados = { titulo: f.titulo, texto: prepararRecuo(f.texto || '', false), numero: f.numero || '', personagem: f.personagem, tema: f.tema.replace(/^sobre\s+/i, ''), multipla: !!f.multipla, aceita_sugestoes: !!f.aceita_sugestoes, fecha_em: deLocal(f.fecha_em) };
    if (CANAIS_DOCX.includes(canal) && f.arquivo) {
      const caminho = `${canal}/${Date.now()}-${f.arquivo.name.replace(/[^\w.\-]+/g, '_')}`;
      const { error } = await sb.storage.from('extras').upload(caminho, f.arquivo, { contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
      if (error) return setErro('Não consegui enviar o .docx: ' + error.message);
      dados.arquivo = caminho; dados.nome_arquivo = f.arquivo.name;
    } else if (CANAIS_DOCX.includes(canal) && !f.id) return setErro(canal === 'sbs' ? 'Escolha o arquivo .docx do SBS.' : 'Escolha o arquivo .docx.');
    if (canal === 'especiais') dados.texto = '';
    const ok = f.id ? await rpc('editar_publicacao', { p_id: f.id, p_dados: dados, p_motivo: f.motivo || null })
      : await rpc('publicar', { p_canal: canal, p_dados: dados, p_opcoes: canal === 'enquetes' ? f.opcoes.split('\n').map((x) => x.trim()).filter(Boolean) : [] });
    if (ok) { setForm(null); carregar(canal); }
  };
  const apagar = async (p) => { if (!confirm('Apagar esta publicação?')) return; const arq = await rpc('apagar_publicacao', { p_id: p.id }); if (arq && typeof arq === 'string') sb.storage.from('extras').remove([arq]); carregar(canal); };

  return (
    <div className="pub-app">
      <aside ref={ladoRef} className={`pub-lado ${verLado ? 'mostrar' : ''}`} aria-label="Canais">
        <div className="chat-lado-tit">{aba === 'noticias' ? 'Notícias' : 'Extras'}</div>
        {canais.map((c) => (
          <button key={c.k} className={`chat-item ${canal === c.k ? 'on' : ''}`} onClick={() => { setCanal(c.k); setVerLado(false); }}>
            <span>{c.ico} {c.nome}</span>{naoLidas[c.k] > 0 && <span className="contador">{fmtContagem(naoLidas[c.k])}</span>}
          </button>
        ))}
        <div style={{ flex: 1 }} />
        <button className="chat-item" onClick={trocarLinks} aria-pressed={semLinks}><span>🔗 {semLinks ? 'Mostrar links' : 'Ocultar links'}</span></button>
      </aside>
      <main className="pub-main">
        <header className="pub-cab">
          <button ref={botaoLado} className="btn btn-ico so-estreito pub-menu" onClick={() => setVerLado(!verLado)} aria-label="Canais">☰{Object.entries(naoLidas).some(([x, n]) => x !== canal && n > 0) && <span className="contador">{fmtContagem(Object.entries(naoLidas).filter(([x]) => x !== canal).reduce((a, [, n]) => a + n, 0))}</span>}</button>
          <div style={{ minWidth: 0, flex: 1 }}><h1 className="pub-h1">{info.ico} {info.nome}</h1><div className="small muted">{info.desc}</div></div>
          {equipe && (!CANAIS_DOCX.includes(canal) || narrador) && !form && <button className="btn primary" onClick={novo}>＋ Publicar</button>}
        </header>
        {erro && <div className="msg erro">{erro} <button className="link-btn" onClick={() => setErro('')}>ok</button></div>}
        {form && <Formulario canal={canal} form={form} setForm={setForm} onSalvar={salvar} onCancelar={() => setForm(null)} proximoNumero={proximoNumero} termos={termos} />}
        <div className="pub-lista" ref={listaRef}>
          {!lista[canal] && !erro && <p className="small muted">Carregando…</p>}
          {lista[canal] && !atuais.length && <div className="card small muted">Nada publicado aqui ainda.</div>}
          {atuais.map((p) => p.apagada ? (equipe && <div key={p.id} className="aviso-apagada">🗑 Publicação apagada · só a equipe vê este aviso</div>) : (
            <article key={p.id} id={`p-${p.id}`} data-mid={p.id} className="card pub">
              <div className="pub-tit">
                {canal === 'curiosidades' && <span className="pub-num">Curiosidade nº {p.numero}</span>}
                {canal === 'sbs' && <span className="pub-num">SBS nº {p.numero}</span>}
                {canal === 'comentarios' ? (
                  <h2><span className="pub-num">Comentário nº {p.numero} de <Linkado texto={p.personagem} linker={linker} semLinks={semLinks} /></span>Sobre <Linkado texto={p.tema} linker={linker} semLinks={semLinks} /></h2>
                ) : <h2>{p.titulo}</h2>}
              </div>
              <div className="small muted pub-meta">{membros[p.autor]?.nome || 'Equipe'} · {quando(p.criada_em)}{p.editada_em && <SeloEditada em={p.editada_em} motivo={p.edit_motivo} />}</div>
              {p.texto && <div className="pub-texto"><TextoLinks texto={p.texto} linker={linker} semLinks={semLinks} /></div>}
              {canal === 'sbs' && p.arquivo && <p style={{ margin: '8px 0 0' }}><Link className="btn primary" href={`/extras/sbs/${p.id}`}>📖 Ler o SBS nº {p.numero}</Link></p>}
              {canal === 'especiais' && p.arquivo && <p style={{ margin: '8px 0 0' }}><Link className="btn primary" href={`/extras/especiais/${p.id}`}>🎬 Abrir</Link></p>}
              {canal === 'enquetes' && <Enquete p={p} opcoes={opcoes[p.id] || []} votos={votos[p.id] || []} eu={eu} equipe={equipe} membros={membros} rpc={rpc} recarregar={() => carregar('enquetes')} />}
              {equipe && (
                <div className="row small pub-acoes">
                  {(!CANAIS_DOCX.includes(canal) || narrador) && <button className="link-btn" onClick={() => editar(p)}>Editar</button>}
                  {canal === 'enquetes' && <button className="link-btn" onClick={async () => { await rpc('encerrar_enquete', { p_publicacao: p.id, p_reabrir: !aberta(p) }); carregar('enquetes'); }}>{aberta(p) ? 'Encerrar votação' : 'Reabrir votação'}</button>}
                  <button className="link-btn apagar" onClick={() => apagar(p)}>Apagar</button>
                </div>
              )}
            </article>
          ))}
        </div>
      </main>
    </div>
  );
}

function Enquete({ p, opcoes, votos, eu, equipe, membros, rpc, recarregar }) {
  const [nova, setNova] = useState('');
  const aberto = aberta(p);
  const total = new Set(votos.map((v) => v.perfil)).size;
  const porOpcao = (id) => votos.filter((v) => v.opcao === id);
  const maior = Math.max(0, ...opcoes.map((o) => porOpcao(o.id).length));
  return (
    <div className="enquete">
      <div className="small muted" style={{ marginBottom: 6 }}>
        {aberto ? (p.fecha_em ? `Votação aberta até ${quando(p.fecha_em)}` : 'Votação aberta') : `🔒 Votação encerrada${p.encerrada_em ? ' em ' + quando(p.encerrada_em) : p.fecha_em ? ' em ' + quando(p.fecha_em) : ''}`}
        {' · '}{p.multipla ? 'pode escolher várias' : 'uma escolha'} · {total} {total === 1 ? 'pessoa votou' : 'pessoas votaram'}
      </div>
      {opcoes.map((o) => {
        const vs = porOpcao(o.id); const meu = vs.some((v) => v.perfil === eu);
        const pct = total ? Math.round((vs.length / total) * 100) : 0;
        return (
          <div key={o.id} className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
            <button className={`enq-op ${meu ? 'meu' : ''} ${!aberto && vs.length === maior && maior > 0 ? 'vence' : ''}`} disabled={!aberto} onClick={async () => { await rpc('votar', { p_publicacao: p.id, p_opcao: o.id }); recarregar(); }}
              title={vs.map((v) => membros[v.perfil]?.nome || 'Membro').join(', ') || 'Ninguém votou ainda'}>
              <span className="enq-barra" style={{ width: pct + '%' }} />
              <span className="enq-txt">{meu ? '✔ ' : ''}{o.texto}{o.criada_por && o.criada_por !== p.autor ? <span className="muted small"> · sugerida por {membros[o.criada_por]?.nome || 'membro'}</span> : ''}</span>
              <span className="enq-n">{vs.length} · {pct}%</span>
            </button>
            {equipe && <button className="chip-x" title="Tirar opção" aria-label={`Tirar a opção ${o.texto}`} onClick={async () => { if (confirm(`Tirar a opção "${o.texto}"? Os votos dela somem.`)) { await rpc('tirar_opcao', { p_opcao: o.id }); recarregar(); } }}>✕</button>}
          </div>
        );
      })}
      {aberto && (equipe || p.aceita_sugestoes) && (
        <div className="row" style={{ gap: 6, marginTop: 6 }}>
          <input className="input" value={nova} maxLength={120} onChange={(e) => setNova(e.target.value)} placeholder={equipe ? '+ adicionar opção' : '+ sugerir uma opção (ex.: o nome de um personagem)'} style={{ flex: 1 }}
            onKeyDown={async (e) => { if (e.key === 'Enter' && nova.trim()) { if (await rpc('sugerir_opcao', { p_publicacao: p.id, p_texto: nova })) { setNova(''); recarregar(); } } }} />
          <button className="btn" disabled={!nova.trim()} onClick={async () => { if (await rpc('sugerir_opcao', { p_publicacao: p.id, p_texto: nova })) { setNova(''); recarregar(); } }}>Adicionar</button>
        </div>
      )}
    </div>
  );
}

function Formulario({ canal, form, setForm, onSalvar, onCancelar, proximoNumero, termos }) {
  const f = form; const muda = (k, v) => setForm((x) => ({ ...x, [k]: v }));
  const [salvando, setSalvando] = useState(false);
  const ir = async () => { setSalvando(true); await onSalvar(); setSalvando(false); };
  const nomes = useMemo(() => Object.keys(termos || {}).sort((a, b) => a.localeCompare(b, 'pt-BR')).slice(0, 2000), [termos]);
  return (
    <div className="card pub-form">
      <b>{f.id ? 'Editar publicação' : 'Nova publicação'}</b>
      {canal === 'comentarios' && (
        <div className="row" style={{ gap: 8 }}>
          <label style={{ flex: '1 1 220px' }}>Personagem<input className="input" list="pub-nomes" value={f.personagem} maxLength={120} onChange={(e) => { muda('personagem', e.target.value); if (!f.id) muda('numero', String(proximoNumero(e.target.value))); }} placeholder="Quem está comentando" /></label>
          <label style={{ flex: '0 1 120px' }}>Nº do comentário<input className="input" type="number" min={1} value={f.numero} onChange={(e) => muda('numero', e.target.value)} /></label>
        </div>
      )}
      {canal === 'comentarios' && (
        <label>Tema<div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}><span className="pub-sobre">Sobre</span><input className="input" list="pub-nomes" value={f.tema.replace(/^sobre\s+/i, '')} maxLength={200} onChange={(e) => muda('tema', e.target.value)} placeholder="um personagem, sistema, organização, local, sentimento…" style={{ flex: 1 }} /></div>
          <span className="small muted">Se o tema (ou o personagem) tiver wiki, vira link sozinho — vale também para os apelidos.</span></label>
      )}
      <datalist id="pub-nomes">{nomes.map((n) => <option key={n} value={n} />)}</datalist>
      {['curiosidades', 'sbs'].includes(canal) && <label style={{ maxWidth: 160 }}>Número<input className="input" type="number" min={1} value={f.numero} onChange={(e) => muda('numero', e.target.value)} /></label>}
      {canal !== 'comentarios' && <label>{canal === 'enquetes' ? 'Pergunta' : 'Título'}<input className="input" value={f.titulo} maxLength={200} onChange={(e) => muda('titulo', e.target.value)} placeholder={canal === 'enquetes' ? 'Ex.: Qual personagem deve ganhar ficha primeiro?' : ''} /></label>}
      {CANAIS_DOCX.includes(canal) ? (
        <label>{canal === 'sbs' ? 'Arquivo .docx do SBS' : 'Arquivo .docx (trailer, teaser…)'}{f.id && <span className="small muted"> (escolha só se quiser trocar)</span>}<input className="input" type="file" accept=".docx" onChange={(e) => muda('arquivo', e.target.files?.[0] || null)} /></label>
      ) : (
        <label>{canal === 'enquetes' ? 'Explicação (opcional)' : 'Texto'}<Editor valor={f.texto} setValor={(t) => muda('texto', t)} onEnviar={ir} linhas={canal === 'enquetes' ? 2 : 6} /></label>
      )}
      {canal === 'enquetes' && <>
        {!f.id && <label>Opções (uma por linha)<textarea className="input" rows={4} value={f.opcoes} onChange={(e) => muda('opcoes', e.target.value)} placeholder={'Satoru\nRentaro\nKagemori'} /></label>}
        <label className="check"><input type="checkbox" checked={f.aceita_sugestoes} onChange={(e) => muda('aceita_sugestoes', e.target.checked)} /> Os membros podem adicionar opções</label>
        <label className="check"><input type="checkbox" checked={f.multipla} onChange={(e) => muda('multipla', e.target.checked)} /> Cada pessoa pode votar em mais de uma opção</label>
        <label style={{ maxWidth: 280 }}>Encerra em (Brasília) <span className="small muted">— vazio = até você encerrar</span><input className="input" type="datetime-local" value={f.fecha_em} onChange={(e) => muda('fecha_em', e.target.value)} /></label>
      </>}
      {f.id && <CampoMotivo valor={f.motivo} setValor={(t) => muda('motivo', t)} />}
      <div className="row" style={{ gap: 8 }}><button className="btn primary" disabled={salvando} onClick={ir}>{salvando ? 'Salvando…' : f.id ? 'Salvar' : 'Publicar'}</button><button className="btn" onClick={onCancelar}>Cancelar</button></div>
    </div>
  );
}
