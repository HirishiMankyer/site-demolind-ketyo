'use client';
import { useState } from 'react';
import Avatar from '../Avatar';
import Texto from '../sessao/Texto';
import ImagemChat from '../ImagemChat';

const hora = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
export default function ChatsCapitulo({ sc, sp, membros }) {
  const [aba, setAba] = useState('sc');
  const lista = aba === 'sc' ? sc : sp;
  return (
    <section className="card" style={{ marginTop: 24 }}>
      <div className="row" style={{ marginBottom: 10 }}>
        <b style={{ marginRight: 8 }}>Chats do capítulo</b>
        <button className="btn" aria-pressed={aba === 'sc'} onClick={() => setAba('sc')}>SC ({sc.length})</button>
        <button className="btn" aria-pressed={aba === 'sp'} onClick={() => setAba('sp')}>SP ({sp.length})</button>
      </div>
      <div style={{ display: 'grid', gap: 10, maxHeight: 420, overflowY: 'auto' }}>
        {lista.map((m) => (
          <div key={m.id} className="chat-m">
            <Avatar perfil={membros[m.autor]} />
            <div><div className="small"><b>{membros[m.autor]?.nome || 'Membro'}</b> <span className="muted">{hora(m.criada_em)}</span></div>{!(m.imagem && m.texto === '🖼') && <Texto texto={m.texto} />}{m.imagem && <ImagemChat caminho={m.imagem} />}</div>
          </div>
        ))}
        {!lista.length && <p className="small muted" style={{ margin: 0 }}>Nenhuma mensagem.</p>}
      </div>
    </section>
  );
}
