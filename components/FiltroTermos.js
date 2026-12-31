'use client';
import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { salvarTermosFiltro, testarFrase } from '../app/acoes/regras';

const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ACOES = { silenciar: ['🔕', 'Silencia 5 min', 'A mensagem não vai e a pessoa fica silenciada por 5 minutos.'], bloquear: ['⛔', 'Só bloqueia', 'A mensagem não vai, sem silenciar.'] };

// Equipe › Filtro: adicionar, tirar e trocar a ação dos termos (só o Narrador mexe)
export default function FiltroTermos({ termos, narrador }) {
  const [lista, setLista] = useState(termos);
  const [novo, setNovo] = useState('');
  const [acaoNova, setAcaoNova] = useState('bloquear');
  const [busca, setBusca] = useState('');
  const [frase, setFrase] = useState('');
  const [teste, setTeste] = useState(null);
  const [msg, setMsg] = useState(null);
  const [pend, iniciar] = useTransition();
  const router = useRouter();

  const gravar = (nova) => {
    const antes = lista; setLista(nova); setMsg(null);
    iniciar(async () => {
      const r = await salvarTermosFiltro(nova.filter((t) => t.acao === 'silenciar').map((t) => t.termo).join(','), nova.filter((t) => t.acao === 'bloquear').map((t) => t.termo).join(','));
      if (r?.erro) { setLista(antes); setMsg(r); } else { setMsg({ ok: 'Salvo.' }); router.refresh(); }
    });
  };
  const adicionar = () => {
    const itens = novo.split(',').map((x) => x.trim().toLowerCase()).filter((x) => x.length >= 2 && x.length <= 60);
    if (!itens.length) return;
    const ja = new Set(lista.map((t) => t.termo));
    const repetidos = itens.filter((x) => ja.has(x));
    const novos = [...new Set(itens.filter((x) => !ja.has(x)))].map((termo) => ({ termo, acao: acaoNova }));
    setNovo('');
    if (repetidos.length) setMsg({ erro: `Já estava na lista: ${repetidos.join(', ')}` });
    if (novos.length) gravar([...lista, ...novos]);
  };
  const tirar = (termo) => { if (confirm(`Tirar "${termo}" do filtro?`)) gravar(lista.filter((t) => t.termo !== termo)); };
  const trocar = (termo) => gravar(lista.map((t) => (t.termo === termo ? { ...t, acao: t.acao === 'silenciar' ? 'bloquear' : 'silenciar' } : t)));

  const vis = useMemo(() => [...lista].filter((t) => !busca || norm(t.termo).includes(norm(busca))).sort((a, b) => a.termo.localeCompare(b.termo, 'pt-BR')), [lista, busca]);
  const grupo = (a) => vis.filter((t) => t.acao === a);

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {narrador ? (
        <section className="card" style={{ display: 'grid', gap: 8 }}>
          <h2 style={{ fontSize: 16, margin: 0 }}>Adicionar termos</h2>
          <p className="small muted" style={{ margin: 0 }}>Pode colocar vários de uma vez, separados por vírgula. Não precisa escrever as variações (s.e m@t@, s3 mata, p0rn0…): o filtro já pega pontos, espaços, traços e números no lugar de letras. O termo só é pego como palavra inteira (ou no plural com "s").</p>
          <div className="row" style={{ gap: 6 }}>
            <input className="input" style={{ flex: '1 1 260px' }} value={novo} maxLength={400} onChange={(e) => setNovo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && adicionar()} placeholder="Ex.: palavra, outra palavra" />
            <select className="input" style={{ width: 'auto' }} value={acaoNova} onChange={(e) => setAcaoNova(e.target.value)} aria-label="O que o termo faz">
              <option value="bloquear">⛔ Só bloqueia</option><option value="silenciar">🔕 Silencia 5 min</option>
            </select>
            <button className="btn primary" disabled={pend || !novo.trim()} onClick={adicionar}>Adicionar</button>
          </div>
          {msg?.erro && <div className="msg erro">{msg.erro}</div>}
          {msg?.ok && !pend && <span className="small muted">✓ {msg.ok}</span>}
        </section>
      ) : <p className="small muted" style={{ margin: 0 }}>Só o Narrador muda as listas. Você pode ver e testar frases.</p>}

      <section className="card" style={{ display: 'grid', gap: 10 }}>
        <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
          <h2 style={{ fontSize: 16, margin: 0 }}>Termos ({lista.length})</h2>
          <input className="search" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar termo…" style={{ width: 220 }} />
        </div>
        {['silenciar', 'bloquear'].map((a) => (
          <div key={a}>
            <div className="small" style={{ fontWeight: 600 }}>{ACOES[a][0]} {ACOES[a][1]} <span className="muted" style={{ fontWeight: 400 }}>· {ACOES[a][2]}</span></div>
            <div className="chips" style={{ marginTop: 6 }}>
              {grupo(a).map((t) => (
                <span key={t.termo} className="chip">
                  {t.termo}
                  {narrador && <>
                    <button className="chip-x" disabled={pend} title={a === 'silenciar' ? 'Passar para "Só bloqueia"' : 'Passar para "Silencia 5 min"'} aria-label={`Trocar a ação de ${t.termo}`} onClick={() => trocar(t.termo)}>{a === 'silenciar' ? '⛔' : '🔕'}</button>
                    <button className="chip-x" disabled={pend} aria-label={`Tirar ${t.termo}`} title="Tirar do filtro" onClick={() => tirar(t.termo)}>✕</button>
                  </>}
                </span>
              ))}
              {!grupo(a).length && <span className="small muted">{busca ? 'Nenhum termo com essa busca.' : 'Nenhum termo.'}</span>}
            </div>
          </div>
        ))}
        {narrador && <p className="small muted" style={{ margin: 0 }}>Em cada termo: {'⛔'}/{'🔕'} troca a ação e ✕ tira do filtro.</p>}
      </section>

      <section className="card" style={{ display: 'grid', gap: 8 }}>
        <h2 style={{ fontSize: 16, margin: 0 }}>Testar uma frase</h2>
        <p className="small muted" style={{ margin: 0 }}>Veja se o filtro pegaria uma mensagem, sem enviar nada nem registrar.</p>
        <div className="row" style={{ gap: 6 }}>
          <input className="input" style={{ flex: '1 1 260px' }} value={frase} maxLength={1000} onChange={(e) => { setFrase(e.target.value); setTeste(null); }} onKeyDown={(e) => e.key === 'Enter' && iniciar(async () => setTeste(await testarFrase(frase)))} placeholder="Escreva uma frase" />
          <button className="btn" disabled={pend || !frase.trim()} onClick={() => iniciar(async () => setTeste(await testarFrase(frase)))}>Testar</button>
        </div>
        {teste && (teste.erro ? <div className="msg erro">{teste.erro}</div>
          : teste.termo ? <div className="msg erro">{ACOES[teste.acao][0]} Pegaria: <b>{teste.termo}</b> ({ACOES[teste.acao][1].toLowerCase()})</div>
          : <div className="msg ok">✓ Passaria, nenhum termo proibido.</div>)}
      </section>
    </div>
  );
}
