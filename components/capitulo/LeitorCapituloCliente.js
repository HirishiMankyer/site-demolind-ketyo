'use client';
import { useCallback, useEffect, useRef } from 'react';
import LeitorCapitulo from './LeitorCapitulo';
// Envolve o leitor com o endereço das imagens do capítulo (funções não passam do servidor para o navegador).
// midiaBase: outro endereço para as imagens (ex.: publicações de Extras)
// Nos capítulos da Biblioteca (capId), também guarda até onde a pessoa leu e o tempo de leitura.
export default function LeitorCapituloCliente({ capId, versao, midiaBase, ...rest }) {
  const midiaUrl = useCallback((rid) => (midiaBase ? `${midiaBase}/${encodeURIComponent(rid)}` : `/api/capitulo/${capId}/midia/${encodeURIComponent(rid)}?v=${versao}`), [capId, versao, midiaBase]);
  const estado = useRef({ maior: 0, enviado: 0, seg: 0 });
  const onProgresso = useCallback((p) => { if (p > estado.current.maior) estado.current.maior = p; }, []);
  useEffect(() => {
    if (!capId) return;
    const e = estado.current;
    const enviar = (fim) => {
      if (e.maior === e.enviado && e.seg < 30 && !fim) return;
      if (e.maior === e.enviado && !e.seg) return;
      const body = JSON.stringify({ capitulo: capId, versao, progresso: e.maior, segundos: e.seg });
      e.enviado = e.maior; e.seg = 0;
      fetch('/api/leitura-capitulo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: !!fim }).catch(() => {});
    };
    const relogio = setInterval(() => { if (document.visibilityState === 'visible') e.seg += 1; }, 1000);
    const envio = setInterval(() => enviar(false), 5000);
    const sair = () => { if (document.visibilityState === 'hidden') enviar(true); };
    document.addEventListener('visibilitychange', sair);
    const fechar = () => enviar(true);
    window.addEventListener('pagehide', fechar);
    return () => { clearInterval(relogio); clearInterval(envio); document.removeEventListener('visibilitychange', sair); window.removeEventListener('pagehide', fechar); enviar(true); };
  }, [capId, versao]);
  return <LeitorCapitulo midiaUrl={midiaUrl} onProgresso={capId ? onProgresso : undefined} {...rest} />;
}
