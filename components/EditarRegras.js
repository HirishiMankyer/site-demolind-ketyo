'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { salvarRegrasSite, salvarTermosFiltro } from '../app/acoes/regras';

// Só o Narrador: editar o texto das regras e as listas do filtro
export default function EditarRegras({ texto, termos }) {
  const [abrir, setAbrir] = useState(false);
  const [t, setT] = useState(texto);
  const [sil, setSil] = useState((termos.silenciar || []).join(', '));
  const [blo, setBlo] = useState((termos.bloquear || []).join(', '));
  const [msg, setMsg] = useState(null);
  const [pend, iniciar] = useTransition();
  const router = useRouter();
  const faz = (fn) => iniciar(async () => { const r = await fn(); setMsg(r); if (r?.ok) router.refresh(); });
  if (!abrir) return <p style={{ marginTop: 12 }}><button className="btn" onClick={() => setAbrir(true)}>✏ Editar as regras e as listas do filtro</button></p>;
  return (
    <section className="card" style={{ marginTop: 14, display: 'grid', gap: 10 }}>
      <h2 style={{ fontSize: 16, margin: 0 }}>Editar as regras</h2>
      <p className="small muted" style={{ margin: 0 }}>Comece a linha com <b># </b> para o título, <b>## </b> para uma seção (faixa colorida) e <b>### </b> para uma subseção. <b>**texto**</b> fica em negrito. As linhas <b>{'{{SILENCIAR}}'}</b> e <b>{'{{BLOQUEAR}}'}</b> mostram as listas do filtro. Ao salvar, todos os membros leem e aceitam de novo.</p>
      <textarea className="input" rows={22} value={t} onChange={(e) => setT(e.target.value)} style={{ fontFamily: 'ui-monospace, monospace', fontSize: 13 }} />
      <div className="row" style={{ gap: 8 }}><button className="btn primary" disabled={pend || t === texto} onClick={() => faz(() => salvarRegrasSite(t))}>Salvar as regras</button></div>
      <h2 style={{ fontSize: 16, margin: '8px 0 0' }}>Listas do filtro</h2>
      <p className="small muted" style={{ margin: 0 }}>Separe os termos por vírgula. Não precisa escrever as variações (s.e m@t@, s3 mata…): o filtro já pega pontos, espaços, traços e números no lugar de letras.</p>
      <label>🔕 Silenciam por 5 minutos (e a mensagem não vai)<textarea className="input" rows={4} value={sil} onChange={(e) => setSil(e.target.value)} /></label>
      <label>⛔ Só bloqueiam a mensagem<textarea className="input" rows={3} value={blo} onChange={(e) => setBlo(e.target.value)} /></label>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn primary" disabled={pend} onClick={() => faz(() => salvarTermosFiltro(sil, blo))}>Salvar as listas</button>
        <button className="btn" onClick={() => setAbrir(false)}>Fechar</button>
      </div>
      {msg?.erro && <div className="msg erro">{msg.erro}</div>}
      {msg?.ok && <div className="msg ok">{msg.ok}</div>}
    </section>
  );
}
