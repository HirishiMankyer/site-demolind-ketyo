'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clienteNavegador } from '../lib/supabase/browser';
import { slugify } from '../lib/slug';
import { registrarVersao } from '../app/acoes/wiki';
import { definirPastasVarias } from '../app/acoes/categorias';
import { categoriasDoDocx } from '../lib/categoriasDocx';
import { bonito, pastaPelasCategorias } from '../lib/pastas';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const nomeDe = (f) => f.name.replace(/\.docx$/i, '').normalize('NFC').trim();

// Envia vários .docx de uma vez. O nome de cada arquivo decide a página:
// se já existe, vira uma versão nova; se não existe, vira uma página nova.
// Categoria de cada uma: automática (a linha "Categorias:" do arquivo, ou a pasta atual se a página já existe,
// ou a mesma da página principal se o arquivo é uma aba "Nome - Aba"), ou escolhida à mão — para uma ou para todas.
export default function EnviarVariasDocx({ narrador, existentes = [], conf = null, pastas = [] }) {
  const input = useRef(null);
  const router = useRouter();
  const [itens, setItens] = useState([]);
  const [estado, setEstado] = useState(narrador ? 'publicada' : 'rascunho');
  const [rascunho, setRascunho] = useState(false);
  const [busy, setBusy] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const nomes = Object.fromEntries(existentes.map((p) => [p.slug, p.name]));
  const pastasDe = Object.fromEntries(existentes.map((p) => [p.slug, p.pastas || []]));
  const [paraTodas, setParaTodas] = useState('');
  const [modoTodas, setModoTodas] = useState('mover');

  // o que o site faria sozinho com este arquivo
  const automatico = (slug, nome, cats) => {
    if (nomes[slug]) return { pastas: pastasDe[slug] || [], motivo: 'continua onde está' };
    if (!conf) return { pastas: [], motivo: 'pela categoria do arquivo' };
    const pasta = pastaPelasCategorias(cats, conf);
    const conhecida = pastas.includes(pasta);
    return { pastas: [pasta], motivo: cats.length ? `pela linha "Categorias: ${cats.join(', ')}"${conhecida ? '' : ' (pasta nova)'}` : 'o arquivo não diz a categoria: vai para a primeira pasta' };
  };

  const adicionar = (lista) => {
    const novos = [...lista].map((f) => {
      const slug = /\.docx$/i.test(f.name) ? slugify(nomeDe(f)) : '';
      return { id: `${f.name}-${f.size}-${f.lastModified}`, arquivo: f, nome: nomeDe(f), slug, existe: !!nomes[slug], status: slug ? 'pronto' : 'erro', msg: slug ? '' : 'Não é um .docx', auto: slug ? automatico(slug, nomeDe(f), []) : null, escolha: null, lendo: !!slug };
    });
    // lê a categoria de cada arquivo (rápido, no próprio navegador)
    for (const n of novos) if (n.slug) categoriasDoDocx(n.arquivo).then((cats) => mudar(n.id, { auto: automatico(n.slug, n.nome, cats), lendo: false }));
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

  // "Rentaro - Poder" é aba de "Rentaro" se a página principal já existe ou vai junto neste envio
  const paiDe = (it) => {
    const m = it.nome?.match(/^(.+?)\s+-\s+(.+)$/); if (!m || nomes[it.slug]) return null;
    const sp = slugify(m[1]);
    return nomes[sp] || itens.find((x) => x.slug === sp && x.status !== 'erro')?.nome || null;
  };
  const pastasFinais = (it) => (paiDe(it) ? [] : it.escolha ?? it.auto?.pastas ?? []);
  const escolherPara = (it, pasta, modo) => {
    const atual = pastasFinais(it);
    const l = modo === 'adicionar' ? [...new Set([...atual, pasta])] : [pasta];
    mudar(it.id, { escolha: l });
  };
  const aplicarTodas = () => {
    if (!paraTodas) return;
    setItens((l) => l.map((i) => (i.status === 'pronto' && !paiDe(i) ? { ...i, escolha: modoTodas === 'adicionar' ? [...new Set([...(i.escolha ?? i.auto?.pastas ?? []), paraTodas])] : [paraTodas] } : i)));
  };
  const voltarAuto = () => setItens((l) => l.map((i) => ({ ...i, escolha: null })));

  const enviar = async () => {
    setBusy(true);
    const sb = clienteNavegador();
    const pastasEscolhidas = {};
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
        // só grava a pasta quando foi escolhida à mão (a automática o site já calcula sozinho)
        if (narrador && it.escolha && !paiDe(it)) pastasEscolhidas[it.existe ? nomes[it.slug] : it.nome] = it.escolha;
      } catch (err) { mudar(it.id, { status: 'erro', msg: err.message }); }
    }
    if (Object.keys(pastasEscolhidas).length) {
      const r = await definirPastasVarias(pastasEscolhidas);
      if (r?.erro) setItens((l) => l.map((i) => (i.status === 'ok' && i.escolha ? { ...i, msg: i.msg + ' · a categoria não foi salva: ' + r.erro } : i)));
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
              {i.auto && i.status !== 'erro' && (
                <span className="envio-pasta small">
                  {paiDe(i) ? <span className="muted">🗂 aba de "{paiDe(i)}": aparece dentro da página dela, não solta na árvore</span> : i.lendo ? <span className="muted">lendo a categoria…</span> : <>
                    📁 {pastasFinais(i).length ? pastasFinais(i).map(bonito).join(' · ') : <span className="muted">—</span>}
                    <span className="muted"> · {i.escolha ? 'escolhida por você' : i.auto.motivo}</span>
                  </>}
                  {narrador && !paiDe(i) && i.status === 'pronto' && !busy && (
                    <>
                      <select className="input" value="" onChange={(e) => { const [modo, p] = e.target.value.split('|'); if (p) escolherPara(i, p, modo); }} aria-label={`Categoria de ${i.nome}`}>
                        <option value="">Trocar…</option>
                        <optgroup label="Só nesta pasta">{pastas.map((p) => <option key={'m' + p} value={'mover|' + p}>{bonito(p)}</option>)}</optgroup>
                        <optgroup label="Também nesta pasta">{pastas.filter((p) => !pastasFinais(i).includes(p)).map((p) => <option key={'a' + p} value={'adicionar|' + p}>+ {bonito(p)}</option>)}</optgroup>
                      </select>
                      {i.escolha && <button className="link-btn" onClick={() => mudar(i.id, { escolha: null })}>automático</button>}
                    </>
                  )}
                </span>
              )}
              {!busy && i.status !== 'ok' && i.status !== 'enviando' && <button className="btn small" onClick={() => tirar(i.id)} aria-label="Tirar da lista">✕</button>}
            </li>
          ))}
        </ul>
      )}

      {narrador && prontos.length > 1 && (
        <div className="row envio-todas" style={{ gap: 6 }}>
          <span className="small"><b>Categoria para todas</b></span>
          <select className="input" style={{ flex: '0 1 260px' }} value={paraTodas} onChange={(e) => setParaTodas(e.target.value)} disabled={busy} aria-label="Categoria para todas">
            <option value="">Escolha a pasta…</option>
            {pastas.map((p) => <option key={p} value={p}>{bonito(p)}</option>)}
          </select>
          <select className="input" style={{ flex: '0 1 170px' }} value={modoTodas} onChange={(e) => setModoTodas(e.target.value)} disabled={busy} aria-label="Como aplicar">
            <option value="mover">só nesta pasta</option>
            <option value="adicionar">também nesta pasta</option>
          </select>
          <button className="btn" disabled={!paraTodas || busy} onClick={aplicarTodas}>Aplicar</button>
          {itens.some((i) => i.escolha) && <button className="btn" disabled={busy} onClick={voltarAuto}>Voltar ao automático</button>}
        </div>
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
