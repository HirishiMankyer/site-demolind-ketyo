'use client';
import { useState, useTransition, useRef } from 'react';
import EscolhaRpg from './EscolhaRpg';
import { useFora } from '../lib/useFora';
import EscolhaProtagonistas from './EscolhaProtagonistas';
import FormAcao from './FormAcao';
import { salvarSessao, cancelarSessao } from '../app/acoes/agenda';

export function NovaSessao({ padrao, proximos, jogadores }) {
  return (
    <FormAcao acao={salvarSessao} botao="Marcar sessão">
      <CamposSessao proximos={proximos} jogadores={jogadores} s={{ rpg: 'RPG W.E.', numero: proximos.rpgs['RPG W.E.'], titulo_capitulo: '', quando: padrao, descricao: '' }} />
    </FormAcao>
  );
}

function CamposSessao({ s, proximos, jogadores = [] }) {
  const [rpg, setRpg] = useState(s.rpg);
  const [gaiden, setGaiden] = useState(s.gaiden_de || '');
  const [numero, setNumero] = useState(s.numero || '');
  return (
    <>
      <div className="row" style={{ alignItems: 'flex-end' }}>
        <EscolhaRpg {...{ proximos, rpg, setRpg, gaiden, setGaiden, numero, setNumero }} />
        <label style={{ flex: '1 1 220px' }}>Título do capítulo (opcional)<input className="input" name="titulo_capitulo" defaultValue={s.titulo_capitulo || ''} maxLength={160} placeholder="Ex.: O Despertar" /></label>
        <label style={{ flex: '0 1 220px' }}>Data e hora (Brasília)<input className="input" type="datetime-local" name="quando" defaultValue={s.quando} required /></label>
        <label style={{ flex: '0 1 170px' }}>Ausência máxima (min)<input className="input" type="number" min={0} max={1440} name="ausencia" defaultValue={s.ausencia_min ?? 30} title="0 = sem limite de ausência" /><span className="small muted">0 = sem limite</span></label>
      </div>
      <EscolhaProtagonistas jogadores={jogadores} rpg={rpg} marcados={s.protagonistas || []} />
      <label>Observação (opcional)<textarea name="descricao" defaultValue={s.descricao} maxLength={1000} style={{ minHeight: 60 }} /></label>
    </>
  );
}

export function EditarSessao({ s, proximos, jogadores }) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef(null);
  useFora(aberto, () => setAberto(false), caixa, { blur: false });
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
    <div style={{ marginTop: 10, width: '100%' }} ref={caixa}>
      <FormAcao acao={salvarSessao} botao="Salvar" extra={<button type="button" className="btn" onClick={() => setAberto(false)}>Fechar</button>}>
        <input type="hidden" name="id" value={s.id} />
        <CamposSessao s={{ ...s, numero: s.numero || Number(/^\s*(?:Cap[ií]tulo\s*)?(\d+)/i.exec(s.titulo)?.[1]) || '', titulo_capitulo: s.titulo_capitulo ?? '' }} proximos={proximos} jogadores={jogadores} />
      </FormAcao>
    </div>
  );
}
