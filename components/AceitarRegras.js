'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import TextoRegras from './TextoRegras';
import { aceitarRegrasSite } from '../app/acoes/regras';
import { sair } from '../app/acoes/auth';

// Tela do primeiro acesso (e quando as regras mudam): ler e aceitar antes de usar o site
export default function AceitarRegras({ regras, nome, mudou }) {
  const [li, setLi] = useState(false);
  const [erro, setErro] = useState('');
  const [pend, iniciar] = useTransition();
  const router = useRouter();
  return (
    <div className="wrap" style={{ maxWidth: 860 }}>
      <div className="card aceitar-regras">
        <p className="small muted" style={{ marginTop: 0 }}>{mudou ? `${nome}, as regras do site mudaram. Leia e aceite de novo para continuar.` : `Bem-vindo, ${nome}! Antes de usar o site, leia e aceite as regras.`}</p>
        <div className="aceitar-regras-texto"><TextoRegras texto={regras.texto} termos={regras.termos} /></div>
        <label className="check" style={{ marginTop: 12 }}><input type="checkbox" checked={li} onChange={(e) => setLi(e.target.checked)} /> Li as regras e concordo com elas</label>
        {erro && <div className="msg erro">{erro}</div>}
        <div className="row" style={{ gap: 8, marginTop: 10 }}>
          <button className="btn primary" disabled={!li || pend} onClick={() => iniciar(async () => { const r = await aceitarRegrasSite(); if (r?.erro) setErro(r.erro); else router.refresh(); })}>{pend ? 'Salvando…' : 'Aceitar e entrar no site'}</button>
          <form action={sair}><button className="btn">Sair</button></form>
        </div>
      </div>
    </div>
  );
}
