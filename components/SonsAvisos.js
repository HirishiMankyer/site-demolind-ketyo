'use client';
import { useState, useTransition } from 'react';
import { SONS, CATEGORIAS, tocar } from '../lib/sons';
import { salvarSons } from '../app/acoes/avisos';

export default function SonsAvisos({ inicial }) {
  const [sons, setSons] = useState(() => Object.fromEntries(CATEGORIAS.map(([k, , p]) => [k, inicial[k] || p])));
  const [pend, start] = useTransition();
  const [msg, setMsg] = useState(null);
  const todos = (som) => { setSons(Object.fromEntries(CATEGORIAS.map(([k]) => [k, som]))); tocar(som); };
  return (
    <section className="card" style={{ marginBottom: 16, display: 'grid', gap: 10 }}>
      <h2 style={{ fontSize: 16, margin: 0 }}>Sons dos avisos</h2>
      <p className="small muted" style={{ margin: 0 }}>Tocam quando um aviso chega com o site ou o app aberto. Com o app fechado, o celular usa o som de notificação dele: no Android, mude em <b>Configurações › Apps › Demolind Ketyo › Notificações</b>.</p>
      <label className="small">Usar o mesmo som para tudo: <select onChange={(e) => e.target.value && todos(e.target.value)} defaultValue=""><option value="">escolher…</option>{SONS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      <div style={{ display: 'grid', gap: 8 }}>
        {CATEGORIAS.map(([k, t]) => (
          <div key={k} className="row" style={{ justifyContent: 'space-between', gap: 8, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
            <span className="small" style={{ flex: '1 1 200px' }}>{t}</span>
            <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
              <select value={sons[k]} onChange={(e) => { setSons({ ...sons, [k]: e.target.value }); tocar(e.target.value); }} aria-label={`Som de ${t}`}>{SONS.map(([s, n]) => <option key={s} value={s}>{n}</option>)}</select>
              <button type="button" className="btn btn-ico" aria-label="Ouvir" title="Ouvir" onClick={() => tocar(sons[k])}>▶</button>
            </span>
          </div>
        ))}
      </div>
      <div className="row" style={{ gap: 10 }}>
        <button className="btn primary" disabled={pend} onClick={() => start(async () => setMsg(await salvarSons(sons)))}>{pend ? 'Salvando…' : 'Salvar sons'}</button>
        {msg?.ok && <span className="msg ok">{msg.ok}</span>}{msg?.erro && <span className="msg erro">{msg.erro}</span>}
      </div>
    </section>
  );
}
