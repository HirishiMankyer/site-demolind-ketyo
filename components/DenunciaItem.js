'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { clienteNavegador } from '../lib/supabase/browser';

const TIPOS = { chat: 'Mensagem do Chat', comentario: 'Comentário', sessao: 'Mensagem de sessão', perfil: 'Perfil' };
const quando = (d) => (d ? new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '');

export default function DenunciaItem({ d, nomes }) {
  const router = useRouter();
  const [nota, setNota] = useState(d.nota || '');
  const [msg, setMsg] = useState('');
  const sb = clienteNavegador();
  const fazer = async (status, remover) => {
    const { error } = await sb.rpc('resolver_denuncia', { p_id: d.id, p_status: status, p_nota: nota, p_remover: remover });
    if (error) setMsg(error.message); else router.refresh();
  };
  const silenciar = async (horas) => {
    if (!d.autor_alvo) return;
    const { error } = await sb.rpc('silenciar', { p_perfil: d.autor_alvo, p_horas: horas, p_motivo: horas ? `Por causa de uma denúncia: ${d.motivo}` : null });
    setMsg(error ? error.message : horas ? `${nomes[d.autor_alvo] || 'Membro'} silenciado por ${horas} h.` : 'Silêncio retirado.');
  };
  return (
    <div className={`card denuncia ${d.status}`}>
      <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
        <span><b>🚩 {d.motivo}</b> <span className="small muted">· {TIPOS[d.tipo]} · {quando(d.criada_em)}</span></span>
        <span className={`tag ${d.status === 'aberta' ? 'oculta' : 'cargo'}`} style={{ marginLeft: 0 }}>{d.status}</span>
      </div>
      <div className="small" style={{ marginTop: 6 }}>De <b>{nomes[d.autor_alvo] || 'membro'}</b>{d.denunciante && <> · denunciado por {nomes[d.denunciante] || 'membro'}</>}</div>
      {d.trecho && d.tipo !== 'perfil' && <blockquote className="denuncia-trecho">{d.trecho}</blockquote>}
      {d.detalhe && <p className="small" style={{ margin: '6px 0' }}><span className="muted">Detalhe:</span> {d.detalhe}</p>}
      <div className="row" style={{ gap: 6, marginTop: 8 }}>
        {d.link && <Link className="btn" href={d.link} target="_blank">Ver onde foi</Link>}
        {d.status === 'aberta' ? <>
          <button className="btn danger" onClick={() => confirm('Remover o conteúdo denunciado e marcar como resolvida?') && fazer('resolvida', true)} disabled={d.tipo === 'perfil'}>Remover conteúdo</button>
          <button className="btn primary" onClick={() => fazer('resolvida', false)}>Resolver</button>
          <button className="btn" onClick={() => fazer('descartada', false)}>Descartar</button>
        </> : <button className="btn" onClick={() => fazer('aberta', false)}>Reabrir</button>}
      </div>
      {d.autor_alvo && (
        <div className="row small" style={{ gap: 6, marginTop: 8 }}>
          <span className="muted">Silenciar {nomes[d.autor_alvo] || 'o autor'}:</span>
          {[1, 24, 168].map((h) => <button key={h} className="btn" onClick={() => silenciar(h)}>{h === 168 ? '7 dias' : h + ' h'}</button>)}
          <button className="btn" onClick={() => silenciar(0)}>Tirar silêncio</button>
        </div>
      )}
      <input className="input" style={{ marginTop: 8 }} value={nota} onChange={(e) => setNota(e.target.value)} maxLength={1000} placeholder="Nota para quem denunciou (opcional, vai junto no aviso)" />
      {d.resolvida_em && <div className="small muted" style={{ marginTop: 4 }}>Analisada por {nomes[d.resolvida_por] || 'equipe'} em {quando(d.resolvida_em)}</div>}
      {msg && <div className="msg ok" style={{ marginTop: 6 }}>{msg}</div>}
    </div>
  );
}
