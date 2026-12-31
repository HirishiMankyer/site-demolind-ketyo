'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clienteNavegador } from '../lib/supabase/browser';
import { slugify } from '../lib/slug';
import { registrarVersao } from '../app/acoes/wiki';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const nomeDe = (f) => f.name.replace(/\.docx$/i, '').normalize('NFC').trim();

// Envia vários .docx de uma vez. O nome de cada arquivo decide a página:
// se já existe, vira uma versão nova; se não existe, vira uma página nova.
export default function EnviarVariasDocx({ narrador, existentes = [] }) {
  const input = useRef(null);
  const router = useRouter();
  const [itens, setItens] = useState([]);
  const [estado, setEstado] = useState(narrador ? 'publicada' : 'rascunho');
  const [rascunho, setRascunho] = useState(false);
  const [busy, setBusy] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const nomes = Object.fromEntries(existentes.map((p) => [p.slug, p.name]));

  const adicionar = (lista) => {
    const novos = [...lista].map((f) => {
      const slug = /\.docx$/i.test(f.name) ? slugify(nomeDe(f)) : '';
      return { id: `${f.name}-${f.size}-${f.lastModified}`, arquivo: f, slug, existe: !!nomes[slug], status: slug ? 'pronto' : 'erro', msg: slug ? '' : 'Não é um .docx' };
    });
    setItens((atual) => {
      const vistos = new Set(atual.map((i) => i.id));
      const juntos = [...atual, ...novos.filter((n) => !vistos.has(n.id))];
      // Dois arquivos para a mesma página: só o primeiro vale.
      const slugs = new Set();
      return juntos.map((i) => {
        if (i.status !== 'pronto' || !i.slug) return i;
        if (slugs.has(i.slug)) return { ...i, status: 'erro', msg: 'Outro arquivo da lista já vai para esta página' };
        slugs.add(i.slug); return i;
      });
    });
    if (input.current) input.current.value = '';
  };

  const mudar = (id, dados) => setItens((l) => l.map((i) => (i.id === id ? { ...i, ...dados } : i)));
  const tirar = (id) => setItens((l) => l.filter((i) => i.id !== id));

  const enviar = async () => {
    setBusy(true);
    const sb = clienteNavegador();
    for (const it of itens) {
      if (it.status !== 'pronto') continue;
      mudar(it.id, { status: 'enviando', msg: '' });
      try {
        const caminho = `${it.slug}/${Date.now()}.docx`;
        const { error } = await sb.storage.from('wiki').upload(caminho, it.arquivo, { contentType: DOCX });
        if (error) throw new Error(error.message);
        const r = await registrarVersao({
          slug: it.slug, caminho, nomeArquivo: it.arquivo.name.normalize('NFC'),
          novaPagina: !it.existe, rascunho: it.existe && rascunho, estado, notas: '',
        });
        if (r?.erro) throw new Error(r.erro);
        mudar(it.id, { status: 'ok', msg: it.existe ? (rascunho ? `Versão ${r.numero} em rascunho` : `Versão ${r.numero} publicada`) : 'Página criada' });
      } catch (err) { mudar(it.id, { status: 'erro', msg: err.message }); }
    }
    setBusy(false);
    router.refresh();
  };

  const prontos = itens.filter((i) => i.status === 'pronto');
  const nNovas = prontos.filter((i) => !i.existe).length;
  const nVersoes = prontos.length - nNovas;
  const icone = { pronto: '•', enviando: '⏳', ok: '✅', erro: '⚠️' };

  return (
    <div className="form">
      <div
        className={`zona-envio${arrastando ? ' ativa' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastando(false); adicionar(e.dataTransfer.files); }}
        onClick={() => input.current?.click()}
      >
        <b>Escolha ou arraste os arquivos .docx aqui</b>
        <span className="small muted">Pode mandar vários de uma vez. O nome de cada arquivo vira o nome da página: se a página já existe, o arquivo entra como versão nova.</span>
        <input ref={input} type="file" accept=".docx" multiple hidden onChange={(e) => adicionar(e.target.files || [])} />
      </div>

      {itens.length > 0 && (
        <ul className="lista-envio">
          {itens.map((i) => (
            <li key={i.id} className={`envio-${i.status}`}>
              <span>{icone[i.status]}</span>
              <span className="envio-nome">{i.arquivo.name}</span>
              <span className="small muted">
                {i.msg || (i.existe ? `versão nova de "${nomes[i.slug]}"` : 'página nova')}
              </span>
              {!busy && i.status !== 'ok' && i.status !== 'enviando' && <button className="btn small" onClick={() => tirar(i.id)} aria-label="Tirar da lista">✕</button>}
            </li>
          ))}
        </ul>
      )}

      {nNovas > 0 && narrador && (
        <label style={{ maxWidth: 260 }}>Estado das páginas novas
          <select value={estado} onChange={(e) => setEstado(e.target.value)} disabled={busy}>
            <option value="publicada">Publicada</option><option value="oculta">Oculta (anti-spoiler)</option><option value="rascunho">Rascunho</option>
          </select>
        </label>
      )}
      {nNovas > 0 && !narrador && <p className="small muted" style={{ margin: 0 }}>Páginas novas enviadas por editores entram como rascunho; o Narrador publica.</p>}
      {nVersoes > 0 && <label className="check"><input type="checkbox" checked={rascunho} disabled={busy} onChange={(e) => setRascunho(e.target.checked)} /> Versões novas como rascunho (conferir antes de publicar)</label>}

      <div className="row" style={{ gap: 6 }}>
        <button className="btn primary" disabled={!prontos.length || busy} onClick={enviar}>
          {busy ? 'Enviando…' : `Enviar ${prontos.length || ''} ${prontos.length === 1 ? 'arquivo' : 'arquivos'}`.replace('  ', ' ')}
        </button>
        {!busy && itens.length > 0 && <button className="btn" onClick={() => setItens([])}>Limpar lista</button>}
      </div>
    </div>
  );
}
