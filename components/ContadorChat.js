'use client';
import { useEffect, useRef, useState } from 'react';
import { clienteNavegador } from '../lib/supabase/browser';
import { fmtContagem } from '../lib/contagem';

// Balão com o total de mensagens não lidas no Chat (aba do topo)
export default function ContadorChat() {
  const [n, setN] = useState(0);
  const t = useRef(null);
  useEffect(() => {
    const sb = clienteNavegador();
    if (!sb) return;
    let vivo = true;
    const contar = () => {
      clearTimeout(t.current);
      t.current = setTimeout(async () => {
        const { data, error } = await sb.rpc('chat_nao_lidas');
        if (vivo && !error) setN((data || []).reduce((a, x) => a + x.n, 0));
      }, 700);
    };
    contar();
    const c = sb.channel('contador-chat').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_mensagens' }, contar).subscribe();
    window.addEventListener('dk-chat-lido', contar);
    const vis = () => { if (document.visibilityState === 'visible') contar(); };
    document.addEventListener('visibilitychange', vis);
    return () => { vivo = false; sb.removeChannel(c); window.removeEventListener('dk-chat-lido', contar); document.removeEventListener('visibilitychange', vis); };
  }, []);
  return n > 0 ? <span className="contador-nav" aria-label={`${n} mensagens não lidas`}>{fmtContagem(n)}</span> : null;
}
