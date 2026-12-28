'use client';
import { useEffect, useState } from 'react';
import { urlImagem } from '../lib/imagens';

// Miniatura de uma imagem do chat; tocar abre em tela cheia.
export default function ImagemChat({ caminho }) {
  const [url, setUrl] = useState(null);
  const [cheia, setCheia] = useState(false);
  useEffect(() => { let vivo = true; urlImagem(caminho).then((u) => vivo && setUrl(u)); return () => { vivo = false; }; }, [caminho]);
  useEffect(() => {
    if (!cheia) return;
    const esc = (e) => e.key === 'Escape' && setCheia(false);
    document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc);
  }, [cheia]);
  if (!url) return <div className="img-chat carregando" aria-label="Carregando imagem" />;
  return (
    <>
      <button type="button" className="img-chat" onClick={() => setCheia(true)} aria-label="Abrir imagem"><img src={url} alt="Imagem enviada" loading="lazy" /></button>
      {cheia && (
        <div className="img-cheia" role="dialog" aria-label="Imagem" onClick={() => setCheia(false)}>
          <img src={url} alt="Imagem enviada" />
          <a className="btn" href={url} target="_blank" rel="noopener" download onClick={(e) => e.stopPropagation()}>Baixar</a>
        </div>
      )}
    </>
  );
}
