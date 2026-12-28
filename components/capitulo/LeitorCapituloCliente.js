'use client';
import { useCallback } from 'react';
import LeitorCapitulo from './LeitorCapitulo';
// Envolve o leitor com o endereço das imagens do capítulo (funções não passam do servidor para o navegador).
export default function LeitorCapituloCliente({ capId, versao, ...rest }) {
  const midiaUrl = useCallback((rid) => `/api/capitulo/${capId}/midia/${encodeURIComponent(rid)}?v=${versao}`, [capId, versao]);
  return <LeitorCapitulo midiaUrl={midiaUrl} {...rest} />;
}
