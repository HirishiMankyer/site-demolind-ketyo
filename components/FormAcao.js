'use client';
import { useActionState } from 'react';

// Formulário ligado a uma ação do servidor, com mensagem de erro/sucesso.
export default function FormAcao({ acao, children, botao, className = 'form', extra }) {
  const [estado, enviar, pendente] = useActionState(acao, null);
  return (
    <form action={enviar} className={className}>
      {children}
      {estado?.erro && <div className="msg erro" role="alert">{estado.erro}</div>}
      {estado?.ok && <div className="msg ok" role="status">{estado.ok}</div>}
      <div className="row">
        <button className="btn primary" type="submit" disabled={pendente}>{pendente ? 'Aguarde…' : botao}</button>
        {extra}
      </div>
    </form>
  );
}
