'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import FormAcao from '../FormAcao';
import EscolhaRpg from '../EscolhaRpg';
import EscolhaPresentes from './EscolhaPresentes';
import EscolhaFeito from './EscolhaFeito';
import { feitoDe } from '../../lib/feito';
import { editarCapitulo, excluirCapitulo } from '../../app/acoes/biblioteca';

// Narrador: corrigir RPG, personagem do Gaiden, número, título e protagonistas presentes; excluir o capítulo.
export default function EditarCapitulo({ cap, proximos, protagonistas = [] }) {
  const router = useRouter();
  const [rpg, setRpg] = useState(cap.rpg);
  const [gaiden, setGaiden] = useState(cap.gaiden_de || '');
  const [numero, setNumero] = useState(cap.numero);
  const [confirmar, setConfirmar] = useState('');
  const [pend, start] = useTransition();
  const [erro, setErro] = useState('');
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <FormAcao acao={editarCapitulo} botao="Salvar dados do capítulo">
        <input type="hidden" name="id" value={cap.id} />
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <EscolhaRpg {...{ proximos, rpg, setRpg, gaiden, setGaiden, numero, setNumero }} />
          <label style={{ flex: '1 1 220px' }}>Título<input className="input" name="titulo" defaultValue={cap.titulo} maxLength={160} /></label>
        </div>
        <EscolhaFeito padrao={feitoDe(cap)} />
        <EscolhaPresentes todos={protagonistas} rpg={rpg} marcados={cap.presentes || []} />
        <p className="small muted" style={{ margin: 0 }}>Ao trocar o RPG, o número sugerido muda para o próximo livre; confira antes de salvar.</p>
      </FormAcao>
      <details>
        <summary className="small" style={{ cursor: 'pointer', color: '#b91c1c' }}>Excluir este capítulo</summary>
        <div className="form" style={{ marginTop: 10 }}>
          <p className="small" style={{ margin: 0 }}>O capítulo some do site e vai para a <b>Lixeira</b> (Equipe → Lixeira), com as mensagens, os chats, os comentários e as versões revisadas. De lá dá para restaurar tudo ou apagar de vez. Para confirmar, digite o número do capítulo ({cap.numero}).</p>
          <div className="row">
            <input className="input" style={{ width: 120 }} value={confirmar} onChange={(e) => setConfirmar(e.target.value)} inputMode="numeric" aria-label="Número do capítulo para confirmar" />
            <button className="btn danger" disabled={pend || confirmar.trim() !== String(cap.numero)} onClick={() => start(async () => { const r = await excluirCapitulo(cap.id); if (r?.erro) setErro(r.erro); else router.push('/biblioteca'); })}>Excluir capítulo</button>
          </div>
          {erro && <div className="msg erro">{erro}</div>}
        </div>
      </details>
    </div>
  );
}
