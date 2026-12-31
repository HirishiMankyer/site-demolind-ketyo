'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { clienteNavegador } from '../../lib/supabase/browser';
import { faltaSql } from '../../lib/forum';
import Editor from '../sessao/Editor';
import Texto from '../sessao/Texto';

// Página de regras: aceitar (membros) ou editar (Narrador)
export default function RegrasForum({ cfg, aceitou, narrador, para }) {
  const router = useRouter();
  const [texto, setTexto] = useState(cfg?.regras || '');
  const [pedir, setPedir] = useState(false);
  const [msg, setMsg] = useState(null);
  const sb = clienteNavegador();
  const aceitar = async () => {
    const { error } = await sb.rpc('aceitar_regras_forum');
    if (error) return setMsg({ erro: faltaSql(error.message) });
    router.push(para && para !== 'novo' ? `/forum/${para}` : '/forum'); router.refresh();
  };
  const salvar = async () => {
    const { error } = await sb.rpc('salvar_regras_forum', { p_texto: texto, p_pedir_de_novo: pedir });
    setMsg(error ? { erro: faltaSql(error.message) } : { ok: pedir ? 'Regras salvas. Todos vão precisar aceitar de novo antes de escrever.' : 'Regras salvas.' });
    router.refresh();
  };
  return (
    <div className="card" style={{ display: 'grid', gap: 12 }}>
      <h1 style={{ fontSize: 24, margin: 0 }}>📜 Regras do Fórum</h1>
      <div className="pub-texto"><Texto texto={cfg?.regras || ''} semLinks /></div>
      {!narrador && (aceitou
        ? <p className="small" style={{ margin: 0, color: '#16a34a' }}>✓ Você já aceitou estas regras.</p>
        : <div className="row" style={{ gap: 8 }}><button className="btn primary" onClick={aceitar}>Li e aceito as regras</button><span className="small muted">Precisa aceitar antes de abrir tópicos e comentar.</span></div>)}
      {narrador && (
        <details>
          <summary style={{ cursor: 'pointer' }}>✏ Editar as regras</summary>
          <div className="form" style={{ marginTop: 8 }}>
            <Editor valor={texto} setValor={setTexto} linhas={10} />
            <label className="check small"><input type="checkbox" checked={pedir} onChange={(e) => setPedir(e.target.checked)} /> Mudança importante: pedir para todos aceitarem de novo</label>
            <div><button className="btn primary" onClick={salvar}>Salvar regras</button></div>
          </div>
        </details>
      )}
      {msg?.erro && <div className="msg erro">{msg.erro}</div>}
      {msg?.ok && <div className="msg ok">{msg.ok}</div>}
    </div>
  );
}
