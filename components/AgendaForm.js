'use client';
import { useState, useTransition } from 'react';
import { RPGS } from '../lib/rpgs';
import FormAcao from './FormAcao';
import { salvarSessao, cancelarSessao } from '../app/acoes/agenda';

export function NovaSessao({ padrao }) {
  return (
    <FormAcao acao={salvarSessao} botao="Marcar sessão">
      <CamposSessao s={{ rpg: 'RPG W.E.', titulo: '', quando: padrao, descricao: '' }} />
    </FormAcao>
  );
}

function CamposSessao({ s }) {
  const [rpg, setRpg] = useState(s.rpg);
  return (
    <>
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <label style={{ flex: '0 1 150px' }}>RPG
          <select name="rpg" value={rpg} onChange={(e) => setRpg(e.target.value)}>{RPGS.map((r) => <option key={r}>{r}</option>)}</select>
        </label>
        {rpg === 'Gaiden' && <label style={{ flex: '0 1 180px' }}>Gaiden de qual personagem<input className="input" name="gaiden_de" defaultValue={s.gaiden_de || ''} maxLength={60} required /></label>}
        <label style={{ flex: '1 1 220px' }}>Título<input className="input" name="titulo" defaultValue={s.titulo} maxLength={120} placeholder="Ex.: Capítulo 152" required /></label>
        <label style={{ flex: '0 1 220px' }}>Data e hora (Brasília)<input className="input" type="datetime-local" name="quando" defaultValue={s.quando} required /></label>
      </div>
      <label>Observação (opcional)<textarea name="descricao" defaultValue={s.descricao} maxLength={1000} style={{ minHeight: 60 }} /></label>
    </>
  );
}

export function EditarSessao({ s }) {
  const [aberto, setAberto] = useState(false);
  const [pend, start] = useTransition();
  const [erro, setErro] = useState('');
  if (!aberto) return (
    <div className="row" style={{ gap: 6 }}>
      <button className="btn" onClick={() => setAberto(true)}>Editar</button>
      <button className="btn danger" disabled={pend} onClick={() => { if (confirm('Cancelar esta sessão? Todos serão avisados.')) start(async () => { const r = await cancelarSessao(s.id); if (r?.erro) setErro(r.erro); }); }}>Cancelar sessão</button>
      {erro && <span className="msg erro">{erro}</span>}
    </div>
  );
  return (
    <div style={{ marginTop: 10, width: '100%' }}>
      <FormAcao acao={salvarSessao} botao="Salvar" extra={<button type="button" className="btn" onClick={() => setAberto(false)}>Fechar</button>}>
        <input type="hidden" name="id" value={s.id} />
        <CamposSessao s={s} />
      </FormAcao>
    </div>
  );
}
