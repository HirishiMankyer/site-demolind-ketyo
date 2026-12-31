'use client';
import { useEffect, useState } from 'react';
import { clienteNavegador } from '../../lib/supabase/browser';
import { fmtContagem } from '../../lib/contagem';

// Balão da aba Fórum: tópicos novos, comentários novos nos tópicos seguidos e (moderação) os que esperam aprovação
const loja = { d: null, ouvintes: new Set(), ligada: false, t: null };
function ligar() {
  if (loja.ligada) return; const sb = clienteNavegador(); if (!sb) return; loja.ligada = true;
  const contar = () => { clearTimeout(loja.t); loja.t = setTimeout(async () => { const { data, error } = await sb.rpc('forum_nao_lidos'); if (!error && data) { loja.d = data; loja.ouvintes.forEach((f) => f(data)); } }, 900); };
  sb.channel('contador-forum').on('postgres_changes', { event: '*', schema: 'public', table: 'forum_topicos' }, contar).subscribe();
  window.addEventListener('dk-forum-lido', contar);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') contar(); });
  setInterval(contar, 120000);
  contar();
}
export default function ContadorForum() {
  const [d, setD] = useState(loja.d);
  useEffect(() => { ligar(); loja.ouvintes.add(setD); return () => loja.ouvintes.delete(setD); }, []);
  if (!d) return null;
  const linhas = [[d.novos, d.novos === 1 ? 'tópico novo' : 'tópicos novos'], [d.comentarios, d.comentarios === 1 ? 'tópico seguido com comentário novo' : 'tópicos seguidos com comentários novos'], [d.pendentes, 'esperando aprovação']].filter(([n]) => n > 0);
  const total = linhas.reduce((a, [n]) => a + n, 0);
  if (!total) return null;
  return (
    <span className="contador contador-topo" tabIndex={0} aria-label={linhas.map(([n, t]) => `${n} ${t}`).join(', ')}>
      {fmtContagem(total)}
      <span className="contador-tip" role="tooltip">{linhas.map(([n, t]) => <span key={t}>{fmtContagem(n)} {t}</span>)}</span>
    </span>
  );
}
