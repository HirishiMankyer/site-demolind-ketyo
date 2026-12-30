'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { restaurar, apagarDeVez } from '../app/acoes/lixeira';

export default function ItemLixeira({ item, rotulo, quando, quem }) {
  const router = useRouter();
  const [pend, iniciar] = useTransition();
  const [erro, setErro] = useState('');
  const fazer = (fn) => iniciar(async () => { const r = await fn(); if (r?.erro) setErro(r.erro); else router.refresh(); });
  const cap = item.tipo === 'capitulo';
  return (
    <div className="card lixeira-item">
      <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
        <span>
          <span className="tag">{cap ? 'Capítulo' : `Versão revisada ${item.numero}`}</span> <b>{rotulo}</b>
          <span className="small muted" style={{ display: 'block', marginTop: 2 }}>
            Apagado em {quando}{quem ? ` por ${quem}` : ''}
            {cap && ` · ${item.mensagens} mensagens · ${item.comentarios} comentários · ${item.versoes} versões .docx`}
          </span>
        </span>
        <span className="row" style={{ gap: 6 }}>
          <button className="btn primary" disabled={pend} onClick={() => fazer(() => restaurar(item.tipo, item.id, cap ? null : item.numero))}>↩ Restaurar</button>
          <button className="btn danger" disabled={pend} onClick={() => { if (confirm(cap ? 'Apagar de vez este capítulo, com todas as mensagens, chats, comentários e arquivos? Não tem volta.' : 'Apagar de vez esta versão .docx? Não tem volta.')) fazer(() => apagarDeVez(item.tipo, item.id, cap ? null : item.numero)); }}>Apagar de vez</button>
        </span>
      </div>
      {erro && <div className="msg erro" style={{ marginTop: 8 }}>{erro}</div>}
    </div>
  );
}
