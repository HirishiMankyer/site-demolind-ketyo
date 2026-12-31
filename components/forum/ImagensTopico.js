'use client';
import { useEffect, useState } from 'react';
import { urlImagem } from '../../lib/imagens';

function Img({ caminho, onAbrir }) {
  const [u, setU] = useState(null);
  useEffect(() => { urlImagem(caminho, 'forum').then(setU); }, [caminho]);
  return <button type="button" className="forum-img" onClick={() => u && onAbrir(u)}>{u ? <img src={u} alt="" loading="lazy" /> : <span className="img-chat carregando" />}</button>;
}

// Imagens do tópico em grade; clicar abre grande
export default function ImagensTopico({ caminhos = [] }) {
  const [grande, setGrande] = useState(null);
  if (!caminhos?.length) return null;
  return (
    <>
      <div className={`forum-imgs n${Math.min(caminhos.length, 3)}`}>{caminhos.map((c) => <Img key={c} caminho={c} onAbrir={setGrande} />)}</div>
      {grande && (
        <div className="foto-ampl-tela" role="dialog" onClick={() => setGrande(null)}>
          <img src={grande} alt="" onClick={(e) => e.stopPropagation()} />
          <div className="row foto-ampl-botoes" onClick={(e) => e.stopPropagation()}><a className="btn" href={grande} target="_blank" rel="noopener">Abrir</a><button className="btn" onClick={() => setGrande(null)}>✕ Fechar</button></div>
        </div>
      )}
    </>
  );
}
