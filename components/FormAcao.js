'use client';
import { useActionState } from 'react';
import CodigosGuard from './CodigosGuard';

// Formulário ligado a uma ação do servidor, com mensagem de erro/sucesso.
export default function FormAcao({ acao, children, botao, className = 'form', extra }) {
  const [estado, enviar, pendente] = useActionState(acao, null);
  // a ação pode devolver códigos D.K Guard para mostrar uma vez (e esconder o formulário)
  if (estado?.codigos && estado.esconder) return <div className={className}>{estado.ok && <div className="msg ok" role="status">{estado.ok}</div>}<CodigosGuard codigos={estado.codigos} depois={estado.depois} /></div>;
  return (
    <form action={enviar} className={className}>
      {children}
      {estado?.erro && <div className="msg erro" role="alert">{estado.erro}</div>}
      {estado?.ok && <div className="msg ok" role="status">{estado.ok}</div>}
      {estado?.codigos && <CodigosGuard codigos={estado.codigos} />}
      <div className="row">
        <button className="btn primary" type="submit" disabled={pendente}>{pendente ? 'Aguarde…' : botao}</button>
        {extra}
      </div>
    </form>
  );
}
