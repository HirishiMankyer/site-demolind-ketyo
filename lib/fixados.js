'use client';
import { useEffect, useState } from 'react';
import { clienteNavegador } from './supabase/browser';

// Membros que a pessoa fixou (ficam no topo das listas de on-line). Guardado na conta (perfis.avisos.fixados).
let cache = null; let pedido = null;
async function ler() {
  const sb = clienteNavegador(); if (!sb) return { eu: null, ids: [] };
  const { data: { session } } = await sb.auth.getSession();
  const eu = session?.user?.id; if (!eu) return { eu: null, ids: [] };
  const { data } = await sb.from('perfis').select('avisos').eq('id', eu).maybeSingle();
  return { eu, ids: data?.avisos?.fixados || [] };
}
export function useFixados() {
  const [ids, setIds] = useState(cache?.ids || []);
  useEffect(() => {
    let vivo = true;
    if (!cache) pedido = pedido || ler().then((r) => (cache = r));
    (cache ? Promise.resolve(cache) : pedido).then((r) => vivo && setIds(r.ids));
    const at = (e) => setIds(e.detail);
    window.addEventListener('dk-fixados', at);
    return () => { vivo = false; window.removeEventListener('dk-fixados', at); };
  }, []);
  return ids;
}
export async function alternarFixado(id) {
  const sb = clienteNavegador();
  const r = cache || (await ler());
  if (!r.eu) return;
  const ids = r.ids.includes(id) ? r.ids.filter((x) => x !== id) : [...r.ids, id].slice(-50);
  const { data } = await sb.from('perfis').select('avisos').eq('id', r.eu).maybeSingle();
  const { error } = await sb.from('perfis').update({ avisos: { ...(data?.avisos || {}), fixados: ids } }).eq('id', r.eu);
  if (error) { alert(error.message); return; }
  cache = { ...r, ids };
  window.dispatchEvent(new CustomEvent('dk-fixados', { detail: ids }));
}
// ordena: fixados primeiro, depois por nome
export const comFixadosPrimeiro = (lista, ids, nomeDe = (m) => m.nome) =>
  [...lista].sort((a, b) => (ids.includes(b.id) - ids.includes(a.id)) || String(nomeDe(a)).localeCompare(String(nomeDe(b)), 'pt-BR'));
