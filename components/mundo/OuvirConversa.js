'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ouvir, notado } from '../../app/acoes/mundoNpc';
import DialogoNPC from './DialogoNPC';

// Ouvir uma conversa entre NPCs: as linhas aparecem aos poucos e, se a pessoa ficar ouvindo tempo demais,
// a barra de "ser notado" enche e os NPCs percebem (efeitos e, se houver, uma conversa de confronto).
export default function OuvirConversa({ conversa, npcs = [], onFechar, ouvirFn = ouvir, notadoFn = notado, falarFn }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState(null);
  const [vistas, setVistas] = useState(0);
  const [tempo, setTempo] = useState(0);      // segundos ouvindo
  const [pego, setPego] = useState(null);     // resposta do servidor quando notam a pessoa
  const [rodada, setRodada] = useState(0);
  const avisou = useRef(false);
  const router = useRouter();
  useEffect(() => {
    let vivo = true;
    avisou.current = false;
    setDados(null); setVistas(0); setTempo(0); setPego(null); setErro(null);
    ouvirFn(conversa.id).then((r) => { if (!vivo) return; if (r.erro) setErro(r.erro); else { setDados(r); setVistas(1); } });
    return () => { vivo = false; };
  }, [conversa.id, rodada]); // eslint-disable-line
  const total = dados?.linhas?.length || 0;
  const acabou = dados && vistas >= total;
  const ativo = dados && !pego && !acabou;
  // uma linha a cada "intervalo" segundos, e o relógio de ser notado
  useEffect(() => {
    if (!ativo) return;
    const t = setInterval(() => setTempo((x) => x + 0.25), 250);
    return () => clearInterval(t);
  }, [ativo]);
  useEffect(() => {
    if (!dados || pego) return;
    const n = Math.min(total, 1 + Math.floor(tempo / (dados.intervalo || 5)));
    if (n !== vistas) setVistas(n);
    if (dados.notar > 0 && tempo >= dados.notar && !avisou.current && vistas < total) {
      avisou.current = true;
      notadoFn(conversa.id).then((r) => setPego(r.erro ? { erro: r.erro } : r));
    }
  }, [tempo]); // eslint-disable-line
  useEffect(() => { if (pego?.expulsar && !pego.texto) { const t = setTimeout(() => router.push(pego.expulsar_para ? `/mundo/${pego.expulsar_para}` : '/mundo'), 4000); return () => clearTimeout(t); } }, [pego]); // eslint-disable-line
  const parte = dados?.notar > 0 ? Math.min(1, tempo / dados.notar) : 0;
  const npcPego = pego?.npc ? npcs.find((n) => n.id === pego.npc) || { id: pego.npc, nome: pego.nome, icone: '' } : null;
  return (
    <div className="mundo-ouvir" role="dialog" aria-label={`Ouvindo: ${conversa.titulo || 'conversa'}`}>
      <div className="row" style={{ justifyContent: 'space-between', gap: 6 }}>
        <b>💭 {conversa.titulo || 'Uma conversa'}</b>
        <button className="btn" onClick={onFechar}>{acabou || pego ? 'Fechar' : 'Afastar-se'}</button>
      </div>
      {erro && <div className="msg erro">{erro}</div>}
      {!dados && !erro && <p className="muted">…</p>}
      {dados && (
        <ol className="mundo-ouvir-linhas" aria-live="polite">
          {dados.linhas.slice(0, vistas).map((l, i) => (
            <li key={i}><b>{l.icone ? `${l.icone} ` : ''}{l.nome}:</b> {l.texto}</li>
          ))}
          {ativo && <li className="muted mundo-ouvir-pontos" aria-hidden="true">…</li>}
        </ol>
      )}
      {dados?.diario && <p className="small mundo-anotado">📔 Anotado no seu Diário.</p>}
      {dados?.notar > 0 && !pego && !acabou && (
        <div className="mundo-notar" title="Se ficar ouvindo até a barra encher, eles notam você">
          <span className="small">👀 Chance de ser notado</span>
          <div className="mundo-notar-barra"><div style={{ width: `${Math.round(parte * 100)}%` }} className={parte > 0.7 ? 'perto' : ''} /></div>
        </div>
      )}
      {acabou && !pego && (
        <div className="row" style={{ gap: 6 }}>
          <span className="small muted">A conversa acabou.</span>
          <button className="btn" onClick={() => setRodada((x) => x + 1)}>Ouvir de novo</button>
        </div>
      )}
      {pego?.erro && <div className="msg erro">{pego.erro}</div>}
      {pego && !pego.erro && (
        npcPego && (pego.texto || pego.bloqueado)
          ? <div style={{ marginTop: 10 }}><DialogoNPC npc={npcPego} inicial={pego} onFechar={onFechar} {...(falarFn ? { falarFn } : {})} /></div>
          : <p className="mundo-bloqueado">Eles notaram você e pararam de falar.{pego.expulsar ? ' Você foi posto para fora daqui.' : ''}</p>
      )}
    </div>
  );
}
