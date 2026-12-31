'use client';
import { useEffect, useRef, useState } from 'react';
import Avatar from './Avatar';

// Foto do perfil: passar o mouse mostra maior; clicar abre em tela cheia (Esc ou clique fora fecha)
export default function FotoAmpliavel({ perfil }) {
  const [olhar, setOlhar] = useState(false);
  const [aberta, setAberta] = useState(false);
  const temMouse = useRef(false);
  useEffect(() => { temMouse.current = window.matchMedia('(hover: hover)').matches; }, []);
  useEffect(() => {
    if (!aberta) return;
    const esc = (e) => e.key === 'Escape' && setAberta(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [aberta]);
  if (!perfil?.foto_url) return <Avatar perfil={perfil} grande />;
  return (
    <span className="foto-ampl" onMouseEnter={() => temMouse.current && setOlhar(true)} onMouseLeave={() => setOlhar(false)}>
      <button type="button" className="foto-ampl-btn" onClick={() => { setOlhar(false); setAberta(true); }} aria-label={`Ver a foto de ${perfil.nome} maior`}>
        <Avatar perfil={perfil} grande />
      </button>
      {olhar && !aberta && <img className="foto-ampl-pop" src={perfil.foto_url} alt="" />}
      {aberta && (
        <div className="foto-ampl-tela" role="dialog" aria-label={`Foto de ${perfil.nome}`} onClick={() => setAberta(false)}>
          <img src={perfil.foto_url} alt={`Foto de ${perfil.nome}`} onClick={(e) => e.stopPropagation()} />
          <div className="row foto-ampl-botoes" onClick={(e) => e.stopPropagation()}>
            <span>{perfil.nome}</span>
            <a className="btn" href={perfil.foto_url} target="_blank" rel="noopener">Abrir</a>
            <button className="btn" onClick={() => setAberta(false)}>✕ Fechar</button>
          </div>
        </div>
      )}
    </span>
  );
}
