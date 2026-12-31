'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clienteNavegador } from '../../lib/supabase/browser';
import { registrarCapitulo } from '../../app/acoes/biblioteca';
import EscolhaRpg from '../EscolhaRpg';
import EscolhaPresentes from './EscolhaPresentes';
import EscolhaFeito from './EscolhaFeito';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const pasta = (rpg, numero, g) => `${(rpg + (g ? '-' + g : '')).normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toLowerCase()}-${numero}`;

// modo "revisao" (capítulo encerrado) ou "narracao" (capítulo só de narração, direto na Biblioteca)
export default function EnviarCapitulo({ modo, capitulo, rpgCap, numeroCap, feitoCap, proximos, protagonistas = [] }) {
  const router = useRouter();
  const input = useRef(null);
  const [arquivo, setArquivo] = useState(null);
  const [rpg, setRpg] = useState(''); // sem RPG escolhido de início, para não cair no W.E. por engano
  const [gaiden, setGaiden] = useState('');
  const [numero, setNumero] = useState('');
  const [titulo, setTitulo] = useState('');
  const [presentes, setPresentes] = useState([]);
  const [feito, setFeito] = useState(modo === 'narracao' ? 'narrado' : feitoCap || 'sessao');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const enviar = async () => {
    if (!arquivo) return;
    setBusy(true); setMsg(null);
    try {
      if (!/\.docx$/i.test(arquivo.name)) throw new Error('Escolha um arquivo .docx.');
      if (modo === 'narracao' && !rpg) throw new Error('Escolha o RPG do capítulo.');
      if (modo === 'narracao' && !Number(numero)) throw new Error('Diga o número do capítulo.');
      const caminho = `${pasta(modo === 'narracao' ? rpg : rpgCap, modo === 'narracao' ? numero : numeroCap, modo === 'narracao' && rpg === 'Gaiden' ? gaiden : '')}/${Date.now()}.docx`;
      if (modo === 'narracao' && rpg === 'Gaiden' && !gaiden.trim()) throw new Error('Diga de qual personagem é o Gaiden.');
      const { error } = await clienteNavegador().storage.from('capitulos').upload(caminho, arquivo, { contentType: DOCX });
      if (error) throw new Error(error.message);
      const r = await registrarCapitulo({ modo, caminho, nomeArquivo: arquivo.name.normalize('NFC'), capitulo, rpg, numero, titulo, gaiden: rpg === 'Gaiden' ? gaiden.trim() : null, presentes, feito });
      if (r?.erro) throw new Error(r.erro);
      if (modo === 'narracao') { router.push(`/biblioteca/${r.id}`); return; }
      setMsg({ ok: `Versão ${r.numero} publicada. As mensagens da sessão não podem mais ser editadas.` });
      setArquivo(null); if (input.current) input.current.value = '';
      router.refresh();
    } catch (e) { setMsg({ erro: e.message }); }
    setBusy(false);
  };
  return (
    <div className="form">
      {modo === 'narracao' && (
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <EscolhaRpg {...{ proximos, rpg, setRpg, gaiden, setGaiden, numero, setNumero }} />
          <label style={{ flex: '1 1 220px' }}>Título (opcional)<input className="input" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={160} /></label>
        </div>
      )}
      {modo === 'narracao' && <EscolhaPresentes todos={protagonistas} rpg={rpg} valor={presentes} setValor={setPresentes} />}
      <EscolhaFeito valor={feito} setValor={setFeito} />
      <label>{modo === 'narracao' ? 'Arquivo do capítulo (.docx)' : 'Versão revisada (.docx)'}
        <input ref={input} type="file" accept=".docx" onChange={(e) => setArquivo(e.target.files?.[0] || null)} />
      </label>
      {modo === 'revisao' && <p className="small muted" style={{ margin: 0 }}>A versão revisada passa a ser a exibida na Biblioteca, e as mensagens da sessão deixam de poder ser editadas. Os chats SP e SC continuam aqui.</p>}
      {msg?.erro && <div className="msg erro">{msg.erro}</div>}
      {msg?.ok && <div className="msg ok">{msg.ok}</div>}
      <div><button className="btn primary" disabled={!arquivo || busy} onClick={enviar}>{busy ? 'Enviando…' : modo === 'narracao' ? 'Publicar na Biblioteca' : 'Enviar versão revisada'}</button></div>
    </div>
  );
}
