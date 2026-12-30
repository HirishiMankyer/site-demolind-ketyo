'use client';
import { useCallback, useEffect, useState } from 'react';
import { clienteNavegador } from './supabase/browser';

// Avisos de "mensagem apagada" que este membro da equipe já dispensou (vale em todos os aparelhos)
export function useDispensadas(origem, ativo) {
  const [set, setSet] = useState(() => new Set());
  const [carregado, setCarregado] = useState(false);
  useEffect(() => {
    if (!ativo) return;
    const sb = clienteNavegador(); if (!sb) return;
    sb.from('apagadas_dispensadas').select('alvo').eq('origem', origem).limit(10000).then(({ data }) => { if (data) setSet(new Set(data.map((x) => Number(x.alvo)))); setCarregado(true); });
  }, [origem, ativo]);
  const dispensar = useCallback((ids) => {
    const l = (Array.isArray(ids) ? ids : [ids]).map(Number).filter(Boolean);
    if (!l.length) return;
    setSet((s) => new Set([...s, ...l]));
    clienteNavegador()?.rpc('dispensar_apagadas', { p_origem: origem, p_ids: l }).then(({ error }) => { if (error) console.error('ocultar aviso:', error.message); });
  }, [origem]);
  // enquanto não sabe quais já foram ocultados, trata todos como ocultos (não pisca na tela)
  const oculto = useCallback((id) => !carregado || set.has(Number(id)), [carregado, set]);
  return [set, dispensar, oculto];
}
