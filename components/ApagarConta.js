'use client';
import { useState } from 'react';
import FormAcao from './FormAcao';
import { apagarMinhaConta } from '../app/acoes/seguranca';

export default function ApagarConta({ nome }) {
  const [aberto, setAberto] = useState(false);
  if (!aberto) return <p className="small" style={{ margin: '12px 0 0' }}><button className="link-btn apagar" onClick={() => setAberto(true)}>Apagar minha conta…</button></p>;
  return (
    <div className="card" style={{ marginTop: 12, borderColor: '#dc2626' }}>
      <b>Apagar a conta de {nome}?</b>
      <p className="small">Somem para sempre: o seu perfil, o seu e-mail, as preferências, as notificações e as conversas privadas. O que você escreveu nas sessões e no Chat continua lá, mas sem o seu nome (para não quebrar a história). Baixe seus dados antes, se quiser guardar.</p>
      <FormAcao acao={apagarMinhaConta} botao="Apagar minha conta" extra={<button type="button" className="btn" onClick={() => setAberto(false)}>Cancelar</button>}>
        <label><span>Digite <b>APAGAR</b> para confirmar</span><input className="input" name="confirma" autoComplete="off" required /></label>
      </FormAcao>
    </div>
  );
}
