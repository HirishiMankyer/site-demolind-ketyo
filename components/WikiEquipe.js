'use client';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import EnviarDocx from './EnviarDocx';
import ApagarWikis from './ApagarWikis';
import { tornarAtual, mudarEstado, salvarNotas } from '../app/acoes/wiki';
import { definirPastas } from '../app/acoes/categorias';

const ESTADOS = { publicada: 'Publicada', oculta: 'Oculta (anti-spoiler)', rascunho: 'Rascunho' };
const data = (d) => d ? new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '—';

export default function WikiEquipe({ slug, estado, versoes, versaoAtual, narrador, pastasAtuais = [], pastasForcadas = [], nomePagina, pastas = [], abas = [] }) {
  const router = useRouter();
  const [pend, start] = useTransition();
  const [msg, setMsg] = useState(null);
  const [novoEstado, setNovoEstado] = useState(estado);
  const [lista, setLista] = useState(pastasAtuais);
  const [nova, setNova] = useState('');
  const igual = lista.length === pastasAtuais.length && lista.every((x, i) => x === pastasAtuais[i]);
  const [verNotas, setVerNotas] = useState(versaoAtual);
  const [notas, setNotas] = useState(versoes.find((v) => v.numero === versaoAtual)?.notas || '');
  const rodar = (fn, ok) => start(async () => {
    setMsg(null);
    const r = await fn();
    if (r?.erro) setMsg({ erro: r.erro }); else { setMsg({ ok }); router.refresh(); }
  });
  return (
    <details className="card painel-equipe" open={versoes.some((v) => v.rascunho)}>
      <summary>Equipe: versões, estado, categoria e apagar</summary>
      <div style={{ display: 'grid', gap: 22, marginTop: 14 }}>
        <section>
          <h3 style={{ fontSize: 14, margin: '0 0 8px' }}>Estado da página</h3>
          {narrador ? (
            <div className="row">
              <select className="input" style={{ width: 240 }} value={novoEstado} onChange={(e) => setNovoEstado(e.target.value)}>
                {Object.entries(ESTADOS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
              </select>
              <button className="btn" disabled={pend || novoEstado === estado} onClick={() => rodar(() => mudarEstado(slug, novoEstado), 'Estado alterado.')}>Salvar estado</button>
            </div>
          ) : <p className="small" style={{ margin: 0 }}>{ESTADOS[estado]} <span className="muted">· só o Narrador publica ou oculta</span></p>}
          <p className="small muted" style={{ marginBottom: 0 }}>Ocultas e rascunhos não aparecem para leitores e jogadores, e o nome delas não vira link para eles.</p>
        </section>

        <section>
          <h3 style={{ fontSize: 14, margin: '0 0 8px' }}>Enviar nova versão</h3>
          <EnviarDocx slug={slug} narrador={narrador} />
        </section>

        <section>
          <h3 style={{ fontSize: 14, margin: '0 0 8px' }}>Histórico de versões</h3>
          <table className="tabela">
            <thead><tr><th>Versão</th><th>Arquivo</th><th>Enviada</th><th>Por</th><th></th></tr></thead>
            <tbody>{[...versoes].reverse().map((v) => (
              <tr key={v.numero}>
                <td><b>{v.numero}</b>{v.numero === versaoAtual && <span className="tag cargo">atual</span>}{v.rascunho && <span className="tag rascunho">rascunho</span>}</td>
                <td>{v.nomeArquivo}</td><td>{v.enviadoEm ? data(v.enviadoEm) : 'arquivo original'}</td><td>{v.autor}</td>
                <td className="row" style={{ gap: 6 }}>
                  {v.numero !== versaoAtual && <Link className="btn" href={`/wiki/${slug}?versao=${v.numero}`}>Ver</Link>}
                  {v.numero !== versaoAtual && <button className="btn" disabled={pend} onClick={() => rodar(() => tornarAtual(slug, v.numero), `A versão ${v.numero} agora é a atual.`)}>{v.rascunho ? 'Publicar' : 'Restaurar'}</button>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </section>

        <section>
          <h3 style={{ fontSize: 14, margin: '0 0 8px' }}>O que mudou (notas da atualização)</h3>
          <div className="row" style={{ gap: 6, marginBottom: 6 }}>
            <span className="small">Versão</span>
            <select className="input" style={{ width: 120 }} value={verNotas} onChange={(e) => { const n = Number(e.target.value); setVerNotas(n); setNotas(versoes.find((v) => v.numero === n)?.notas || ''); }}>
              {[...versoes].reverse().map((v) => <option key={v.numero} value={v.numero}>{v.numero}{v.numero === versaoAtual ? ' (atual)' : ''}</option>)}
            </select>
          </div>
          <textarea className="input" rows={4} maxLength={6000} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Escreva o que mudou nesta versão. Aparece no ícone 🆕 quando a versão for a atual e a página tiver sido atualizada." style={{ width: '100%' }} />
          <div style={{ marginTop: 6 }}><button className="btn" disabled={pend} onClick={() => rodar(() => salvarNotas(slug, verNotas, notas), 'Notas salvas.')}>Salvar notas</button></div>
        </section>

        <section>
          <h3 style={{ fontSize: 14, margin: '0 0 8px' }}>Categorias (pastas na Wiki)</h3>
          {narrador ? (
            <div style={{ display: 'grid', gap: 8 }}>
              <div className="row" style={{ gap: 6 }}>
                {lista.map((p) => (
                  <span key={p} className="chip-pasta">{p.split('/').join(' › ')}
                    <button type="button" aria-label={`Tirar de ${p}`} onClick={() => setLista((l) => l.filter((x) => x !== p))}>✕</button>
                  </span>
                ))}
                {!lista.length && <span className="small muted">Nenhuma escolhida: fica na pasta do .docx.</span>}
              </div>
              <div className="row" style={{ gap: 6 }}>
                <select className="input" style={{ width: 300 }} value={nova} onChange={(e) => setNova(e.target.value)} aria-label="Categoria para adicionar">
                  <option value="">Escolha uma categoria…</option>
                  {pastas.filter((p) => !lista.includes(p)).map((p) => <option key={p} value={p}>{p.split('/').join(' › ')}</option>)}
                </select>
                <button className="btn" disabled={!nova} onClick={() => { setLista((l) => [...l, nova]); setNova(''); }}>Adicionar</button>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button className="btn primary" disabled={pend || igual} onClick={() => rodar(() => definirPastas(nomePagina, lista), 'Categorias salvas.')}>Salvar categorias</button>
                {pastasForcadas.length > 0 && <button className="btn" disabled={pend} title="Tira as categorias escolhidas à mão e volta a usar a do .docx" onClick={() => rodar(() => definirPastas(nomePagina, []), 'A página voltou à pasta do .docx.')}>Voltar à pasta do .docx</button>}
                <Link className="btn" href="/equipe/categorias">Gerenciar categorias</Link>
              </div>
            </div>
          ) : <p className="small" style={{ margin: 0 }}>{pastasAtuais.map((p) => p.split('/').join(' › ')).join(' · ')} <span className="muted">· só o Narrador muda as categorias</span></p>}
          <p className="small muted" style={{ marginBottom: 0 }}>A página pode ficar em quantas categorias quiser e aparece em todas na árvore da Wiki.</p>
        </section>
        {narrador && (
          <section>
            <h3 style={{ fontSize: 14, margin: '0 0 8px' }}>Apagar wiki</h3>
            <ApagarWikis paginas={[{ slug, nome: nomePagina, abas }]} depois={(r) => { if (r.apagadas) router.push('/wiki'); }} />
          </section>
        )}
        {msg?.erro && <div className="msg erro">{msg.erro}</div>}
        {msg?.ok && <div className="msg ok">{msg.ok}</div>}
      </div>
    </details>
  );
}
