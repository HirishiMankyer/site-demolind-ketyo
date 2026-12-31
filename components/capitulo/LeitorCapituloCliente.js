'use client';
import { useCallback } from 'react';
import LeitorCapitulo from './LeitorCapitulo';
// Envolve o leitor com o endereço das imagens do capítulo (funções não passam do servidor para o navegador).
// midiaBase: outro endereço para as imagens (ex.: publicações de Extras)
export default function LeitorCapituloCliente({ capId, versao, midiaBase, ...rest }) {
  const midiaUrl = useCallback((rid) => (midiaBase ? `${midiaBase}/${encodeURIComponent(rid)}` : `/api/capitulo/${capId}/midia/${encodeURIComponent(rid)}?v=${versao}`), [capId, versao, midiaBase]);
  return <LeitorCapitulo midiaUrl={midiaUrl} {...rest} />;
}
