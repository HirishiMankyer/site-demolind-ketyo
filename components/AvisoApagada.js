'use client';
// Aviso que só a equipe vê no lugar de uma mensagem apagada
const TZ = 'America/Sao_Paulo';
const quando = (d) => (d ? new Date(d).toLocaleString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');

export default function AvisoApagada({ oque = 'Mensagem', de, por, em, onOcultar, onOcultarTodos, total = 0 }) {
  return (
    <div className="aviso-apagada" role="note">
      <span className="aviso-apagada-ico" aria-hidden="true">🗑</span>
      <span className="aviso-apagada-txt">
        {oque} de <b>{de || 'membro'}</b> apagada{por ? <> por <b>{por === de ? 'quem escreveu' : por}</b></> : ''}{em ? ` · ${quando(em)}` : ''}
        <span className="aviso-apagada-nota"> · só a equipe vê este aviso</span>
      </span>
      <span className="aviso-apagada-acoes">
        {onOcultar && <button className="link-btn" onClick={onOcultar} title="Ocultar este aviso para você">ocultar</button>}
        {onOcultarTodos && total > 1 && <button className="link-btn" onClick={onOcultarTodos} title="Ocultar todos os avisos de mensagens apagadas daqui">ocultar todos ({total})</button>}
      </span>
    </div>
  );
}
