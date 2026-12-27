'use client';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import EnviarDocx from './EnviarDocx';
import { tornarAtual, mudarEstado, salvarApelidos } from '../app/acoes/wiki';

const ESTADOS = { publicada: 'Publicada', oculta: 'Oculta (anti-spoiler)', rascunho: 'Rascunho' };
const data = (d) => d ? new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '—';

export default function WikiEquipe({ slug, estado, versoes, versaoAtual, narrador, apelidos }) {
  const router = useRouter();
  const [pend, start] = useTransition();
  const [msg, setMsg] = useState(null);
  const [novoEstado, setNovoEstado] = useState(estado);
  const [ap, setAp] = useState(apelidos.join(', '));
  const rodar = (fn, ok) => start(async () => {
    setMsg(null);
    const r = await fn();
    if (r?.erro) setMsg({ erro: r.erro }); else { setMsg({ ok }); router.refresh(); }
  });
  return (
    <details className="card painel-equipe" open={versoes.some((v) => v.rascunho)}>
      <summary>Equipe: versões, estado e apelidos</summary>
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
          <h3 style={{ fontSize: 14, margin: '0 0 8px' }}>Apelidos (também viram link para esta página)</h3>
          <div className="row">
            <input className="input" style={{ flex: '1 1 260px' }} value={ap} onChange={(e) => setAp(e.target.value)} placeholder="Ex.: Kaidou, Trilha" />
            <button className="btn" disabled={pend} onClick={() => rodar(() => salvarApelidos(slug, ap), 'Apelidos salvos.')}>Salvar apelidos</button>
          </div>
        </section>
        {msg?.erro && <div className="msg erro">{msg.erro}</div>}
        {msg?.ok && <div className="msg ok">{msg.ok}</div>}
      </div>
    </details>
  );
}
