'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clienteNavegador } from '../lib/supabase/browser';
import { slugify } from '../lib/slug';
import { registrarVersao } from '../app/acoes/wiki';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

// Envia um .docx: nova versão de uma página (slug) ou página nova (sem slug).
export default function EnviarDocx({ slug, narrador }) {
  const input = useRef(null);
  const router = useRouter();
  const [arquivo, setArquivo] = useState(null);
  const [rascunho, setRascunho] = useState(false);
  const [estado, setEstado] = useState(narrador ? 'publicada' : 'rascunho');
  const [msg, setMsg] = useState(null);
  const [notas, setNotas] = useState('');
  const [busy, setBusy] = useState(false);
  const nova = !slug;

  const enviar = async () => {
    if (!arquivo) return;
    setBusy(true); setMsg(null);
    try {
      if (!/\.docx$/i.test(arquivo.name)) throw new Error('Escolha um arquivo .docx.');
      const nome = arquivo.name.replace(/\.docx$/i, '').normalize('NFC').trim();
      const alvo = slug || slugify(nome);
      if (!alvo) throw new Error('Nome de arquivo inválido.');
      const caminho = `${alvo}/${Date.now()}.docx`;
      const sb = clienteNavegador();
      const { error } = await sb.storage.from('wiki').upload(caminho, arquivo, { contentType: DOCX });
      if (error) throw new Error(error.message);
      const r = await registrarVersao({ slug: alvo, caminho, nomeArquivo: arquivo.name.normalize('NFC'), rascunho: !nova && rascunho, novaPagina: nova, estado, notas: nova ? '' : notas });
      if (r?.erro) throw new Error(r.erro);
      setArquivo(null); setNotas(''); if (input.current) input.current.value = '';
      if (nova) { router.push(`/wiki/${alvo}`); return; }
      setMsg({ ok: rascunho ? `Versão ${r.numero} enviada como rascunho. Ela aparece no histórico para conferir antes de publicar.` : `Versão ${r.numero} publicada.` });
      router.refresh();
    } catch (err) { setMsg({ erro: err.message }); }
    setBusy(false);
  };

  return (
    <div className="form">
      <label>{nova ? 'Arquivo da página nova (o nome do arquivo vira o nome da página)' : 'Arquivo da nova versão'}
        <input ref={input} type="file" accept=".docx" onChange={(e) => setArquivo(e.target.files?.[0] || null)} />
      </label>
      {!nova && <label className="check"><input type="checkbox" checked={rascunho} onChange={(e) => setRascunho(e.target.checked)} /> Enviar como rascunho (conferir antes de publicar)</label>}
      {nova && narrador && (
        <label style={{ maxWidth: 260 }}>Estado da página
          <select value={estado} onChange={(e) => setEstado(e.target.value)}>
            <option value="publicada">Publicada</option><option value="oculta">Oculta (anti-spoiler)</option><option value="rascunho">Rascunho</option>
          </select>
        </label>
      )}
      {!nova && (
        <label>O que mudou nesta versão <span className="muted small">(opcional · aparece para todos no ícone 🆕 ao lado de "atualizada em", e pode ser baixado em .docx)</span>
          <textarea className="input" rows={4} maxLength={6000} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder={'Ex.:\n- Nova seção "Classes de Rankagi"\n- Corrigido o nome da Kantouryuu'} />
        </label>
      )}
      {nova && !narrador && <p className="small muted" style={{ margin: 0 }}>Páginas novas enviadas por editores entram como rascunho; o Narrador publica.</p>}
      {msg?.erro && <div className="msg erro">{msg.erro}</div>}
      {msg?.ok && <div className="msg ok">{msg.ok}</div>}
      <div><button className="btn primary" disabled={!arquivo || busy} onClick={enviar}>{busy ? 'Enviando…' : nova ? 'Criar página' : 'Enviar nova versão'}</button></div>
    </div>
  );
}
