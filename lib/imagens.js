'use client';
import { clienteNavegador } from './supabase/browser';

// Diminui a imagem no próprio aparelho antes de enviar (até 1600 px, WebP) — sobe rápido e ocupa pouco.
export async function comprimirImagem(arquivo, max = 1600) {
  if (!arquivo?.type?.startsWith('image/')) throw new Error('Escolha uma imagem.');
  if (arquivo.type === 'image/gif') { if (arquivo.size > 8e6) throw new Error('GIF muito grande (máx. 8 MB).'); return { blob: arquivo, ext: 'gif' }; }
  const bmp = await createImageBitmap(arquivo).catch(() => null);
  if (!bmp) throw new Error('Não consegui abrir esta imagem.');
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.85));
  if (!blob) throw new Error('Não consegui preparar a imagem.');
  return { blob, ext: 'webp' };
}

// Envia para a pasta "chat" e devolve o caminho. `pasta` termina sem barra, ex.: "publico/<id>".
export async function enviarImagem(arquivo, pasta, bucket = 'chat') {
  const { blob, ext } = await comprimirImagem(arquivo);
  const nome = `${pasta}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await clienteNavegador().storage.from(bucket).upload(nome, blob, { contentType: blob.type || 'image/' + ext });
  if (error) throw new Error(/bucket|not found/i.test(error.message) ? 'Falta rodar o chat.sql no Supabase.' : error.message);
  return nome;
}

const cache = new Map();
export async function urlImagem(caminho, bucket = 'chat') {
  const chave = bucket + ':' + caminho;
  const c = cache.get(chave);
  if (c && c.ate > Date.now()) return c.url;
  const { data } = await clienteNavegador().storage.from(bucket).createSignedUrl(caminho, 3600);
  if (data?.signedUrl) cache.set(chave, { url: data.signedUrl, ate: Date.now() + 3500e3 });
  return data?.signedUrl || null;
}

// Endereço que baixa o arquivo (em vez de abrir)
export async function urlBaixar(caminho) {
  const nome = String(caminho).split('/').pop();
  const { data } = await clienteNavegador().storage.from('chat').createSignedUrl(caminho, 3600, { download: nome });
  return data?.signedUrl || null;
}
