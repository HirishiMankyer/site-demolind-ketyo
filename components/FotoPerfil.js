'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Avatar from './Avatar';
import { clienteNavegador } from '../lib/supabase/browser';
import { salvarFoto } from '../app/acoes/conta';

// Reduz a foto para 800x800 (recorte central) antes de enviar — grande o bastante para ver ampliada no perfil.
async function reduzir(file) {
  const img = await createImageBitmap(file);
  const lado = Math.min(img.width, img.height);
  const c = document.createElement('canvas'); c.width = c.height = Math.min(800, lado);
  c.getContext('2d').drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88));
}

export default function FotoPerfil({ perfil }) {
  const input = useRef(null);
  const router = useRouter();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const enviar = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setBusy(true); setMsg('');
    try {
      const blob = await reduzir(f);
      const sb = clienteNavegador();
      const caminho = `${perfil.id}/foto-${Date.now()}.jpg`;
      const { error } = await sb.storage.from('fotos').upload(caminho, blob, { contentType: 'image/jpeg' });
      if (error) throw error;
      const url = `/api/avatar/${caminho}`; // a pasta é privada: o site entrega a foto só para quem está logado
      const r = await salvarFoto(url);
      if (r?.erro) throw new Error(r.erro);
      router.refresh();
    } catch (err) { setMsg('Não deu certo: ' + err.message); }
    setBusy(false);
    e.target.value = '';
  };
  const remover = async () => { setBusy(true); await salvarFoto(''); router.refresh(); setBusy(false); };
  return (
    <div className="row" style={{ gap: 16 }}>
      <Avatar perfil={perfil} grande />
      <div className="row">
        <input ref={input} type="file" accept="image/*" hidden onChange={enviar} />
        <button type="button" className="btn" disabled={busy} onClick={() => input.current.click()}>{busy ? 'Enviando…' : 'Trocar foto'}</button>
        {perfil.foto_url && <button type="button" className="btn" disabled={busy} onClick={remover}>Remover</button>}
        {msg && <div className="msg erro">{msg}</div>}
      </div>
    </div>
  );
}
