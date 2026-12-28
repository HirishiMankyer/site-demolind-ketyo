'use client';
import { useRef, useState } from 'react';
import { clienteNavegador } from '../lib/supabase/browser';
import { useFora } from '../lib/useFora';

const MOTIVOS = ['Ofensa ou assédio', 'Spoiler sem aviso', 'Spam ou flood', 'Conteúdo impróprio', 'Informação pessoal exposta', 'Outro'];

// 🚩 Denunciar uma mensagem, comentário ou perfil para a equipe.
export default function BotaoDenunciar({ tipo, alvo, rotulo = '🚩 Denunciar', className = 'link-btn' }) {
  const [aberto, setAberto] = useState(false);
  const [motivo, setMotivo] = useState(MOTIVOS[0]);
  const [detalhe, setDetalhe] = useState('');
  const [msg, setMsg] = useState(null);
  const [env, setEnv] = useState(false);
  const caixa = useRef(null);
  useFora(aberto, () => setAberto(false), caixa, { blur: false });
  const enviar = async () => {
    setEnv(true);
    const { error } = await clienteNavegador().rpc('denunciar', { p_tipo: tipo, p_alvo: String(alvo), p_motivo: motivo, p_detalhe: detalhe });
    setEnv(false);
    if (error) setMsg({ erro: /denunciar/.test(error.message) ? 'As denúncias ainda não foram ativadas (falta o chat-2.sql).' : error.message });
    else { setMsg({ ok: 'Denúncia enviada. A equipe vai analisar. Obrigado!' }); setTimeout(() => setAberto(false), 1800); }
  };
  return (
    <span className="denuncia-wrap" ref={caixa}>
      <button type="button" className={className} onClick={() => { setAberto(!aberto); setMsg(null); }} title="Denunciar para a equipe">{rotulo}</button>
      {aberto && (
        <div className="denuncia-pop" role="dialog" aria-label="Denunciar">
          <b style={{ fontSize: 14 }}>Denunciar para a equipe</b>
          <div style={{ display: 'grid', gap: 4 }}>
            {MOTIVOS.map((m) => <label key={m} className="check small"><input type="radio" name={`motivo-${tipo}-${alvo}`} checked={motivo === m} onChange={() => setMotivo(m)} /> {m}</label>)}
          </div>
          <textarea className="input" rows={2} maxLength={1000} value={detalhe} onChange={(e) => setDetalhe(e.target.value)} placeholder="Conte o que aconteceu (opcional)" />
          <div className="row" style={{ gap: 6 }}>
            <button type="button" className="btn primary" disabled={env} onClick={enviar}>{env ? 'Enviando…' : 'Enviar denúncia'}</button>
            <button type="button" className="btn" onClick={() => setAberto(false)}>Cancelar</button>
          </div>
          {msg?.ok && <div className="msg ok">{msg.ok}</div>}{msg?.erro && <div className="msg erro">{msg.erro}</div>}
        </div>
      )}
    </span>
  );
}
