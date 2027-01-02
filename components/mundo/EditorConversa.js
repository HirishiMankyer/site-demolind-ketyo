'use client';
import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { salvarConversa, apagarConversa } from '../../app/acoes/mundoNpc';
import EditorCondicoes, { EditorEfeitos, alvosDe } from './EditorCondicoes';
import OuvirConversa from './OuvirConversa';

const corta = (t, n = 50) => { const s = String(t || ''); return s.length > n ? s.slice(0, n) + '…' : s; };

// Editor de uma conversa entre NPCs: linhas, tempo entre elas, tempo até ser notado e o que acontece ao ser notado
export default function EditorConversa({ conversa, local, opcoes }) {
  const router = useRouter();
  const [pend, iniciar] = useTransition();
  const [msg, setMsg] = useState(null);
  const [apagar, setApagar] = useState(false);
  const [testar, setTestar] = useState(0);
  const base = {
    titulo: conversa.titulo || '', linhas: conversa.linhas || [], intervalo: conversa.intervalo ?? 5, notar: conversa.notar ?? 30,
    notado_npc: conversa.notado_npc || '', notado_fala: conversa.notado_fala || '', notado_efeitos: conversa.notado_efeitos || [],
    nota_diario: conversa.nota_diario || '', condicoes: conversa.condicoes || [], estado: conversa.estado, ordem: conversa.ordem || 0
  };
  const [c, setC] = useState(base);
  const mudou = JSON.stringify(c) !== JSON.stringify(base);
  const alvos = alvosDe(opcoes);
  const daqui = opcoes.npcs.filter((n) => n.local === conversa.local);
  const npcsLinha = daqui.length ? daqui : opcoes.npcs;
  const falasNotado = opcoes.falas.filter((f) => f.npc === Number(c.notado_npc));
  const duracao = Math.max(0, c.linhas.length - 1) * Number(c.intervalo || 0);
  const m = (k) => (e) => setC((x) => ({ ...x, [k]: e.target.value }));
  const linha = (i, d) => setC((x) => ({ ...x, linhas: x.linhas.map((l, j) => (j === i ? { ...l, ...d } : l)) }));
  const mover = (i, d) => setC((x) => { const l = [...x.linhas]; const j = i + d; if (j < 0 || j >= l.length) return x; [l[i], l[j]] = [l[j], l[i]]; return { ...x, linhas: l }; });
  const salvar = () => iniciar(async () => { setMsg(null); const r = await salvarConversa({ ...c, id: conversa.id }); if (r?.erro) setMsg({ erro: r.erro }); else { setMsg({ ok: 'Conversa salva.' }); router.refresh(); } });
  return (
    <div className="wrap mundo">
      <nav className="mundo-trilha"><Link href="/mundo">Mundo</Link> › {local ? <Link href={`/mundo/${local.id}`}>{local.nome}</Link> : '…'} › <b>{conversa.titulo || 'Conversa'}</b></nav>
      <header className="mundo-cab">
        <h1>💭 {conversa.titulo || 'Conversa'}</h1>
        {conversa.estado === 'rascunho' && <span className="chip aviso">Rascunho</span>}
        {local && <Link className="btn" href={`/mundo/${local.id}`}>↩ Voltar ao lugar</Link>}
      </header>
      {msg?.erro && <div className="msg erro" style={{ marginBottom: 10 }}>{msg.erro}</div>}
      {msg?.ok && <div className="msg ok" style={{ marginBottom: 10 }}>{msg.ok}</div>}

      <section className="mundo-editor" style={{ borderTop: 0, marginTop: 0 }}>
        <div className="mundo-form">
          <div className="row" style={{ gap: 8 }}>
            <label style={{ flex: 1 }}>Nome (aparece para todos)<input className="input" value={c.titulo} onChange={m('titulo')} maxLength={80} /></label>
            <label>Ordem<input className="input" type="number" value={c.ordem} onChange={m('ordem')} style={{ width: 80 }} /></label>
            <label>Situação<select className="input" value={c.estado} onChange={m('estado')}><option value="rascunho">Rascunho (só Equipe vê)</option><option value="publicado">Publicado (todos veem)</option></select></label>
          </div>
        </div>

        <h2>Linhas · {c.linhas.length}</h2>
        <p className="small muted">As linhas aparecem uma de cada vez, para quem está ouvindo.</p>
        <div className="mundo-linhas">
          {c.linhas.map((l, i) => (
            <div key={i} className="mundo-linha">
              <select className="input" value={l.npc || ''} onChange={(e) => linha(i, { npc: Number(e.target.value) || null })} aria-label="Quem fala">
                <option value="">Quem fala…</option>
                {npcsLinha.map((n) => <option key={n.id} value={n.id}>{n.icone ? `${n.icone} ` : ''}{n.nome}</option>)}
              </select>
              <textarea className="input" rows={2} value={l.texto} onChange={(e) => linha(i, { texto: e.target.value })} maxLength={1000} aria-label="O que diz" />
              <span className="mundo-linha-botoes">
                <button type="button" className="btn" onClick={() => mover(i, -1)} disabled={i === 0} aria-label="Subir">↑</button>
                <button type="button" className="btn" onClick={() => mover(i, 1)} disabled={i === c.linhas.length - 1} aria-label="Descer">↓</button>
                <button type="button" className="btn" onClick={() => setC((x) => ({ ...x, linhas: x.linhas.filter((_, j) => j !== i) }))} aria-label="Tirar linha">✕</button>
              </span>
            </div>
          ))}
          <button type="button" className="btn" disabled={c.linhas.length >= 60} onClick={() => setC((x) => ({ ...x, linhas: [...x.linhas, { npc: x.linhas.length >= 2 ? x.linhas[x.linhas.length - 2].npc : null, texto: '' }] }))}>＋ Linha</button>
          {!daqui.length && <p className="small muted">Este lugar ainda não tem NPCs; a lista mostra os NPCs de todo o Mundo.</p>}
        </div>

        <h2>Tempo e ser notado</h2>
        <div className="mundo-form">
          <div className="row" style={{ gap: 8 }}>
            <label>Segundos entre as linhas<input className="input" type="number" min={1} max={60} value={c.intervalo} onChange={m('intervalo')} style={{ width: 110 }} /></label>
            <label>Segundos até ser notado (0 = nunca)<input className="input" type="number" min={0} max={900} value={c.notar} onChange={m('notar')} style={{ width: 110 }} /></label>
          </div>
          <p className="small muted" style={{ margin: 0 }}>
            A conversa dura uns {duracao} segundos. {Number(c.notar) > 0 && Number(c.notar) >= duracao ? '⚠ Com esse tempo, ninguém é notado: só dá para ser notado enquanto eles ainda estão falando.' : Number(c.notar) > 0 ? `Quem ouvir por ${c.notar} segundos é notado.` : 'Ninguém é notado.'}
          </p>
          {Number(c.notar) > 0 && (
            <>
              <div className="row" style={{ gap: 8 }}>
                <label>Quem nota e vem falar
                  <select className="input" value={c.notado_npc || ''} onChange={(e) => setC({ ...c, notado_npc: e.target.value, notado_fala: '' })}>
                    <option value="">Ninguém vem falar (só os efeitos)</option>
                    {npcsLinha.map((n) => <option key={n.id} value={n.id}>{n.nome}</option>)}
                  </select>
                </label>
                {c.notado_npc && (
                  <label style={{ flex: 1 }}>Com a fala
                    <select className="input" value={c.notado_fala || ''} onChange={m('notado_fala')}>
                      <option value="">Escolha uma fala desse NPC…</option>
                      {falasNotado.map((f) => <option key={f.id} value={f.id}>{f.titulo || corta(f.texto)}</option>)}
                    </select>
                  </label>
                )}
              </div>
              {c.notado_npc && !falasNotado.length && <p className="small muted" style={{ margin: 0 }}>Esse NPC ainda não tem falas. Crie a fala de confronto no editor dele (pode deixar "sem caminho": ela é aberta por aqui).</p>}
              <div className="small"><b>Ao ser notado:</b></div>
              <EditorEfeitos value={c.notado_efeitos} onChange={(v) => setC({ ...c, notado_efeitos: v })} alvos={alvos} rotuloNpc="de quem notou" />
            </>
          )}
        </div>

        <h2>Condições e Diário</h2>
        <div className="mundo-form">
          <div className="small"><b>A conversa só aparece se:</b> <span className="muted">(ex.: turno da noite, ou só depois de examinar algo)</span></div>
          <EditorCondicoes value={c.condicoes} onChange={(v) => setC({ ...c, condicoes: v })} alvos={alvos} />
          <label>Anotar no Diário de quem ouvir (deixe vazio para não anotar)
            <textarea className="input" rows={2} value={c.nota_diario} onChange={m('nota_diario')} maxLength={1000} />
          </label>
        </div>

        <div className="row" style={{ gap: 8, marginTop: 12 }}>
          <button className="btn" disabled={pend || !mudou} onClick={salvar}>{mudou ? 'Salvar conversa' : 'Conversa salva'}</button>
          {!apagar ? <button className="btn perigo" onClick={() => setApagar(true)}>Apagar conversa</button> : (
            <>
              <button className="btn perigo" disabled={pend} onClick={() => iniciar(async () => { const r = await apagarConversa(conversa.id); if (r?.erro) setMsg({ erro: r.erro }); else router.push(local ? `/mundo/${local.id}` : '/mundo'); })}>Apagar de vez</button>
              <button className="btn" onClick={() => setApagar(false)}>Cancelar</button>
            </>
          )}
        </div>

        <h2>▶ Testar</h2>
        <p className="small muted">Usa a versão salva, o personagem de "Andando como" e a hora do painel de teste. Conta como progresso seu.</p>
        {testar ? <OuvirConversa key={testar} conversa={conversa} npcs={opcoes.npcs} onFechar={() => setTestar(0)} /> : <button className="btn" disabled={mudou || !conversa.linhas?.length} onClick={() => setTestar(Date.now())}>{mudou ? 'Salve antes de testar' : 'Começar a ouvir'}</button>}
      </section>
    </div>
  );
}
