'use client';
import { useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { salvarNpc, apagarNpc, enviarRetrato, renomearRetrato, apagarRetrato, salvarFala, apagarFala, falaInicial, salvarResposta, apagarResposta, testeHumor } from '../../app/acoes/mundoNpc';
import { rostoHumor } from '../../lib/mundoCond';
import DialogoNPC from './DialogoNPC';
import EditorCondicoes, { EditorEfeitos, alvosDe, resumo, resumoEfeitos } from './EditorCondicoes';

const rotuloFala = (f, i) => `#${i + 1}${f.titulo ? ` · ${f.titulo}` : ` · ${(f.texto || '(vazia)').slice(0, 40)}${(f.texto || '').length > 40 ? '…' : ''}`}`;

export default function EditorNpc({ npc, local, retratos, falas, respostas, opcoes = {}, humor = null }) {
  const router = useRouter();
  const [pend, iniciar] = useTransition();
  const [msg, setMsg] = useState(null);
  const [testar, setTestar] = useState(0);
  const fazer = (fn, depois) => iniciar(async () => { setMsg(null); const r = await fn(); if (r?.erro) setMsg({ erro: r.erro }); else { if (depois) depois(r); router.refresh(); } });
  const indice = Object.fromEntries(falas.map((f, i) => [f.id, i]));
  const chegam = (id) => respostas.filter((r) => r.proxima === id).length;
  const alvos = alvosDe(opcoes);
  return (
    <div className="wrap mundo">
      <nav className="mundo-trilha"><Link href="/mundo">Mundo</Link> › {local ? <Link href={`/mundo/${local.id}`}>{local.nome}</Link> : '…'} › <b>{npc.nome}</b></nav>
      <header className="mundo-cab">
        <h1>{npc.icone ? `${npc.icone} ` : ''}{npc.nome}</h1>
        {npc.estado === 'rascunho' && <span className="chip aviso">Rascunho</span>}
        {local && <Link className="btn" href={`/mundo/${local.id}`}>↩ Voltar ao lugar</Link>}
      </header>
      {msg?.erro && <div className="msg erro" style={{ marginBottom: 10 }}>{msg.erro}</div>}

      <section className="mundo-editor" style={{ borderTop: 0, marginTop: 0 }}>
        <details open={!falas.length}>
          <summary>Dados do NPC</summary>
          <DadosNpc npc={npc} pend={pend} fazer={fazer} router={router} local={local} />
        </details>

        <details open>
          <summary>Retratos (expressões) · {retratos.length}</summary>
          <p className="small muted" style={{ marginTop: 6 }}>Cada retrato é uma expressão (neutro, sorrindo, desconfiado…). Em cada fala você escolhe qual aparece. PNG com fundo transparente fica melhor.</p>
          <div className="mundo-retratos">
            {retratos.map((r) => <Retrato key={r.id} r={r} pend={pend} fazer={fazer} />)}
          </div>
          <NovoRetrato npc={npc.id} pend={pend} fazer={fazer} />
        </details>

        <h2>Falas · {falas.length}</h2>
        <p className="small muted">A conversa começa pela fala marcada como <b>início</b>, a não ser que uma <b>saudação especial</b> valha para quem chega (a primeira que valer, pela ordem). Cada resposta leva a outra fala ou encerra a conversa. Falas e respostas com <b>condições</b> só aparecem para quem cumpre todas elas; uma resposta que leva a uma fala bloqueada também some.</p>
        {falas.map((f, i) => (
          <Fala key={f.id + '-' + JSON.stringify(base(f))} f={f} i={i} inicial={npc.fala_inicial === f.id} npc={npc.id} falas={falas} retratos={retratos}
            respostas={respostas.filter((r) => r.fala === f.id)} chegam={chegam(f.id)} pend={pend} fazer={fazer} indice={indice} alvos={alvos} />
        ))}
        <NovaFala npc={npc.id} pend={pend} fazer={fazer} retratos={retratos} primeira={!falas.length} alvos={alvos} falas={falas} indice={indice} />

        <HumorTeste npc={npc} humor={humor} pend={pend} fazer={fazer} />

        <h2>▶ Testar a conversa</h2>
        <p className="small muted">Funciona mesmo em rascunho, só para a Equipe. Usa o personagem escolhido em <b>Andando como</b> e a hora do painel de teste, lá no mapa. O teste conta como progresso seu (zere pelo painel de teste).</p>
        {testar ? <DialogoNPC key={testar} npc={npc} onFechar={() => setTestar(0)} /> : <button className="btn" onClick={() => setTestar(Date.now())} disabled={!npc.fala_inicial && !falas.some((f) => f.saudacao)}>Começar conversa</button>}
      </section>
    </div>
  );
}

function DadosNpc({ npc, pend, fazer, router, local }) {
  const [c, setC] = useState({ nome: npc.nome, icone: npc.icone, descricao: npc.descricao, estado: npc.estado, ordem: npc.ordem, humor_volta: npc.humor_volta ?? 10 });
  const [apagar, setApagar] = useState(false);
  const m = (k) => (e) => setC((x) => ({ ...x, [k]: e.target.value }));
  return (
    <>
      <form className="mundo-form" onSubmit={(e) => { e.preventDefault(); fazer(() => salvarNpc({ ...c, id: npc.id })); }}>
        <div className="row" style={{ gap: 8 }}>
          <label style={{ flex: 1 }}>Nome<input className="input" value={c.nome} onChange={m('nome')} maxLength={80} required /></label>
          <label>Ícone<input className="input" value={c.icone} onChange={m('icone')} maxLength={8} style={{ width: 90 }} /></label>
          <label>Ordem<input className="input" type="number" value={c.ordem} onChange={m('ordem')} style={{ width: 80 }} /></label>
        </div>
        <label>Quem é (uma linha)<input className="input" value={c.descricao} onChange={m('descricao')} maxLength={600} /></label>
        <label>Humor volta ao normal (pontos por hora; 0 = só muda com as escolhas)<input className="input" type="number" min={0} max={100} value={c.humor_volta} onChange={m('humor_volta')} style={{ width: 110 }} /></label>
        <label>Situação<select className="input" value={c.estado} onChange={m('estado')}><option value="rascunho">Rascunho (só Equipe vê)</option><option value="publicado">Publicado (todos veem)</option></select></label>
        <button className="btn" disabled={pend}>Salvar NPC</button>
      </form>
      <div style={{ marginTop: 10 }}>
        {!apagar ? <button className="btn perigo" onClick={() => setApagar(true)}>Apagar NPC</button> : (
          <div className="caixa-perigo">Apagar "{npc.nome}" com todas as falas e retratos?
            <div className="row" style={{ gap: 6, marginTop: 6 }}>
              <button className="btn perigo" disabled={pend} onClick={() => fazer(() => apagarNpc(npc.id), () => router.push(local ? `/mundo/${local.id}` : '/mundo'))}>Apagar de vez</button>
              <button className="btn" onClick={() => setApagar(false)}>Cancelar</button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Retrato({ r, pend, fazer }) {
  const [nome, setNome] = useState(r.nome);
  return (
    <div className="mundo-retrato">
      <img src={`/api/mundo/retrato/${r.id}?v=${encodeURIComponent(r.imagem)}`} alt={r.nome} />
      <input className="input" value={nome} onChange={(e) => setNome(e.target.value)} onBlur={() => { if (nome.trim() && nome !== r.nome) fazer(() => renomearRetrato(r.id, nome)); }} aria-label="Nome da expressão" maxLength={40} />
      <button className="btn" disabled={pend} onClick={() => fazer(() => apagarRetrato(r.id))}>Apagar</button>
    </div>
  );
}

function NovoRetrato({ npc, pend, fazer }) {
  const arq = useRef(null);
  const [nome, setNome] = useState('');
  return (
    <div className="row" style={{ gap: 6, marginTop: 8 }}>
      <input className="input" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Expressão (ex.: sorrindo)" maxLength={40} style={{ width: 200 }} />
      <input ref={arq} type="file" accept="image/png,image/jpeg,image/webp" />
      <button className="btn" disabled={pend} onClick={() => { const f = arq.current?.files?.[0]; if (!f) return; const fd = new FormData(); fd.set('npc', String(npc)); fd.set('nome', nome || 'neutro'); fd.set('arquivo', f); fazer(() => enviarRetrato(fd), () => { setNome(''); if (arq.current) arq.current.value = ''; }); }}>Enviar retrato</button>
    </div>
  );
}

function SeletorRetrato({ value, onChange, retratos }) {
  return (
    <select className="input" value={value || ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">Manter a expressão anterior</option>
      {retratos.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
    </select>
  );
}

const base = (f) => ({ titulo: f.titulo, texto: f.texto, retrato: f.retrato || '', condicoes: f.condicoes || [], saudacao: !!f.saudacao, nota_diario: f.nota_diario || '', efeitos: f.efeitos || [], variante_de: f.variante_de || '' });
function Fala({ f, i, inicial, npc, falas, retratos, respostas, chegam, pend, fazer, indice, alvos }) {
  const [c, setC] = useState(base(f));
  const [apagar, setApagar] = useState(false);
  const mudou = JSON.stringify(c) !== JSON.stringify(base(f));
  const nc = (f.condicoes || []).length;
  return (
    <div className={`mundo-fala ${inicial ? 'inicial' : ''}`} id={`fala-${f.id}`}>
      <div className="row" style={{ justifyContent: 'space-between', gap: 6 }}>
        <b>{rotuloFala(f, i)}</b>
        <span className="row" style={{ gap: 6 }}>
          {inicial ? <span className="chip ok">início</span> : !f.saudacao && <button className="btn" disabled={pend} onClick={() => fazer(() => falaInicial(npc, f.id))}>Tornar início</button>}
          {f.saudacao && <span className="chip ok" title="Começa a conversa se as condições valerem">saudação especial</span>}
          {nc > 0 && <span className="chip especial" title={resumo(f.condicoes, alvos)}>✦ {nc} condiç{nc > 1 ? 'ões' : 'ão'}</span>}
          {f.nota_diario && <span className="chip" title={f.nota_diario}>📔 Diário</span>}
          {f.variante_de && <span className="chip especial" title="Substitui a outra fala quando as condições valem">↻ variante de #{(indice[f.variante_de] ?? -1) + 1}</span>}
          {(f.efeitos || []).length > 0 && <span className="chip" title={resumoEfeitos(f.efeitos, alvos)}>⚡ {f.efeitos.length} efeito{f.efeitos.length > 1 ? 's' : ''}</span>}
          {!inicial && !f.saudacao && !f.variante_de && !chegam && <span className="chip aviso" title="Nenhuma resposta leva até aqui">sem caminho</span>}
          {!apagar ? <button className="btn perigo" onClick={() => setApagar(true)}>Apagar</button> : <><button className="btn perigo" disabled={pend} onClick={() => fazer(() => apagarFala(f.id))}>Apagar de vez</button><button className="btn" onClick={() => setApagar(false)}>Cancelar</button></>}
        </span>
      </div>
      <div className="mundo-form">
        <div className="row" style={{ gap: 8 }}>
          <label style={{ flex: 1 }}>Nome interno (só a Equipe vê)<input className="input" value={c.titulo} onChange={(e) => setC({ ...c, titulo: e.target.value })} maxLength={80} placeholder="ex.: fala do lacre" /></label>
          <label>Expressão<SeletorRetrato value={c.retrato} onChange={(v) => setC({ ...c, retrato: v })} retratos={retratos} /></label>
        </div>
        <label>O que o NPC diz<textarea className="input" rows={3} value={c.texto} onChange={(e) => setC({ ...c, texto: e.target.value })} maxLength={3000} /></label>
        <ExtrasFala c={c} setC={setC} alvos={alvos} falas={falas} indice={indice} eu={f.id} npc={npc} />
        <div><button className="btn" disabled={pend || !mudou} onClick={() => fazer(() => salvarFala({ ...c, id: f.id }))}>{mudou ? 'Salvar fala' : 'Fala salva'}</button></div>
      </div>
      <div className="mundo-respostas">
        <div className="small"><b>Respostas da pessoa</b> {respostas.length ? '' : <span className="muted">(sem respostas, a conversa termina aqui)</span>}</div>
        {respostas.map((r) => <Resposta key={r.id + r.texto + r.proxima + JSON.stringify(r.condicoes || [])} r={r} falas={falas} indice={indice} pend={pend} fazer={fazer} alvos={alvos} />)}
        <Resposta novo fala={f.id} falas={falas} indice={indice} pend={pend} fazer={fazer} alvos={alvos} />
      </div>
    </div>
  );
}

function Resposta({ r = {}, novo, fala, falas, indice, pend, fazer, alvos }) {
  const [texto, setTexto] = useState(r.texto || '');
  const [prox, setProx] = useState(r.proxima || '');
  const [conds, setConds] = useState(r.condicoes || []);
  const [efs, setEfs] = useState(r.efeitos || []);
  const [abrirC, setAbrirC] = useState(false);
  const mudou = novo ? texto.trim() : texto !== r.texto || String(prox || '') !== String(r.proxima || '') || JSON.stringify(conds) !== JSON.stringify(r.condicoes || []) || JSON.stringify(efs) !== JSON.stringify(r.efeitos || []);
  return (
    <>
    <div className="mundo-resposta">
      <input className="input" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={novo ? '＋ Nova resposta…' : ''} maxLength={400} aria-label="Texto da resposta" />
      <select className="input" value={prox || ''} onChange={(e) => setProx(e.target.value)} aria-label="Leva a">
        <option value="">→ Encerra a conversa</option>
        {falas.map((f) => <option key={f.id} value={f.id}>→ {rotuloFala(f, indice[f.id])}</option>)}
      </select>
      <button className="btn" disabled={pend || !mudou} onClick={() => fazer(() => salvarResposta({ id: r.id, fala: fala ?? r.fala, texto, proxima: prox || null, condicoes: conds, efeitos: efs }), () => { if (novo) { setTexto(''); setProx(''); setConds([]); setEfs([]); setAbrirC(false); } })}>{novo ? 'Adicionar' : 'Salvar'}</button>
      <button type="button" className={`btn ${conds.length || efs.length ? 'especial' : ''}`} onClick={() => setAbrirC(!abrirC)} aria-expanded={abrirC} title={[conds.length ? 'Condições: ' + resumo(conds, alvos) : '', efs.length ? 'Efeitos: ' + resumoEfeitos(efs, alvos) : ''].filter(Boolean).join(' | ') || 'Condições e efeitos da resposta'}>✦{conds.length ? ` ${conds.length}` : ''}{efs.length ? ` ⚡${efs.length}` : ''}</button>
      {!novo && <button className="btn" disabled={pend} onClick={() => fazer(() => apagarResposta(r.id))} aria-label="Apagar resposta">✕</button>}
    </div>
    {abrirC && (
      <div className="mundo-resposta-conds">
        <div className="small"><b>A resposta só aparece se:</b></div>
        <EditorCondicoes value={conds} onChange={setConds} alvos={alvos} />
        <div className="small" style={{ marginTop: 6 }}><b>⚡ Quando a pessoa escolhe esta resposta:</b></div>
        <EditorEfeitos value={efs} onChange={setEfs} alvos={alvos} />
      </div>
    )}
    </>
  );
}

const VAZIA = { titulo: '', texto: '', retrato: '', condicoes: [], saudacao: false, nota_diario: '', efeitos: [], variante_de: '' };
function NovaFala({ npc, pend, fazer, retratos, primeira, alvos, falas = [], indice = {} }) {
  const [c, setC] = useState(VAZIA);
  return (
    <details className="mundo-fala nova" open={primeira}>
      <summary>＋ Nova fala{primeira ? ' (a primeira vira o início)' : ''}</summary>
      <div className="mundo-form">
        <div className="row" style={{ gap: 8 }}>
          <label style={{ flex: 1 }}>Nome interno<input className="input" value={c.titulo} onChange={(e) => setC({ ...c, titulo: e.target.value })} maxLength={80} /></label>
          <label>Expressão<SeletorRetrato value={c.retrato} onChange={(v) => setC({ ...c, retrato: v })} retratos={retratos} /></label>
        </div>
        <label>O que o NPC diz<textarea className="input" rows={3} value={c.texto} onChange={(e) => setC({ ...c, texto: e.target.value })} maxLength={3000} /></label>
        <ExtrasFala c={c} setC={setC} alvos={alvos} falas={falas} indice={indice} npc={npc} />
        <div><button className="btn" disabled={pend || !c.texto.trim()} onClick={() => fazer(() => salvarFala({ ...c, npc }), () => setC(VAZIA))}>Criar fala</button></div>
      </div>
    </details>
  );
}

// Condições, saudação especial e anotação no Diário de uma fala
function ExtrasFala({ c, setC, alvos, falas = [], indice = {}, eu = null, npc }) {
  const n = c.condicoes.length;
  const ne = c.efeitos.length;
  return (
    <details className="mundo-fala-extras" open={n > 0 || c.saudacao || !!c.nota_diario || ne > 0 || !!c.variante_de}>
      <summary className="small">✦ Condições, efeitos, variante e Diário{n ? ` · ${n} condiç${n > 1 ? 'ões' : 'ão'}` : ''}{ne ? ` · ${ne} efeito${ne > 1 ? 's' : ''}` : ''}</summary>
      <div className="small"><b>A fala só aparece se:</b></div>
      <EditorCondicoes value={c.condicoes} onChange={(v) => setC({ ...c, condicoes: v })} alvos={alvos} npcAtual={npc} />
      <label className="small">↻ Variante de outra fala (quando as condições valem, esta fala aparece no lugar da outra; ex.: a 3ª vez que pedem a mesma bebida)
        <select className="input" value={c.variante_de || ''} onChange={(e) => setC({ ...c, variante_de: e.target.value })}>
          <option value="">Não é variante</option>
          {falas.filter((f) => f.id !== eu && !f.variante_de).map((f) => <option key={f.id} value={f.id}>{rotuloFala(f, indice[f.id])}</option>)}
        </select>
      </label>
      <div className="small"><b>⚡ Quando a pessoa ouve esta fala:</b></div>
      <EditorEfeitos value={c.efeitos} onChange={(v) => setC({ ...c, efeitos: v })} alvos={alvos} />
      <label className="check small"><input type="checkbox" checked={c.saudacao} onChange={(e) => setC({ ...c, saudacao: e.target.checked })} /> <span><b>Saudação especial:</b> começa a conversa no lugar da fala de início, para quem cumprir as condições (ex.: quando o Takumi chega, ou quando a pessoa volta).</span></label>
      <label className="small">Anotar no Diário de quem ouvir (deixe vazio para não anotar)
        <textarea className="input" rows={2} value={c.nota_diario} onChange={(e) => setC({ ...c, nota_diario: e.target.value })} maxLength={1000} placeholder="ex.: O técnico disse que o lacre foi trocado na madrugada." />
      </label>
    </details>
  );
}

// Painel de teste do humor: o seu humor com este NPC, para o personagem de "Andando como"
function HumorTeste({ npc, humor, pend, fazer }) {
  const [h, setH] = useState(humor);
  if (!h) return null;
  const rosto = rostoHumor(h.humor);
  const mudar = (valor, desbloquear) => fazer(() => testeHumor(npc.id, valor, desbloquear), (r) => setH({ humor: r.humor, ate: r.ate, como: h.como }));
  return (
    <details className="mundo-teste">
      <summary>🧪 Humor de teste · <b>{rosto.r} {h.humor}</b> <span className="small muted">({rosto.t}{h.ate ? ', não quer falar agora' : ''}; andando como {h.como})</span></summary>
      <div className="mundo-teste-corpo">
        <p className="small muted" style={{ marginTop: 0 }}>O humor vai de −100 a 100 e é separado por personagem. Mude aqui para testar falas com condição de humor.</p>
        <div className="row" style={{ gap: 6 }}>
          {[-100, -50, -20, 0, 20, 50, 100].map((v) => <button key={v} className="btn" disabled={pend} aria-pressed={h.humor === v} onClick={() => mudar(v, false)}>{v > 0 ? '+' : ''}{v}</button>)}
          {h.ate && <button className="btn" disabled={pend} onClick={() => mudar(null, true)}>Desbloquear</button>}
        </div>
      </div>
    </details>
  );
}
