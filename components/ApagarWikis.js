'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { apagarWikis } from '../app/acoes/wiki';

// Apagar de vez uma ou várias wikis. Pede para digitar APAGAR, porque não tem volta.
// paginas: [{ slug, nome, abas?: [{ slug, nome }] }]
export default function ApagarWikis({ paginas, depois, rotulo }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState('');
  const [comAbas, setComAbas] = useState(true);
  const [msg, setMsg] = useState(null);
  const [pend, iniciar] = useTransition();
  const abas = paginas.flatMap((p) => p.abas || []).filter((a) => !paginas.some((p) => p.slug === a.slug));
  const alvo = comAbas ? [...paginas, ...abas] : paginas;
  const n = alvo.length;
  const confirmar = () => iniciar(async () => {
    setMsg(null);
    const r = await apagarWikis(alvo.map((p) => ({ slug: p.slug, nome: p.nome })));
    if (r.erro) { setMsg({ erro: r.erro }); return; }
    setMsg(r.erros?.length ? { erro: `Apaguei ${r.apagadas}. Não consegui: ${r.erros.join(' · ')}` } : { ok: `${r.apagadas} wiki${r.apagadas === 1 ? '' : 's'} apagada${r.apagadas === 1 ? '' : 's'}.` });
    setTexto(''); setAberto(false);
    if (depois) depois(r); else router.refresh();
  });
  if (!paginas.length) return null;
  return (
    <div className="apagar-wikis">
      {!aberto ? (
        <button className="btn perigo" onClick={() => setAberto(true)}>{rotulo || (paginas.length === 1 ? 'Apagar esta wiki' : `Apagar ${paginas.length} wikis`)}</button>
      ) : (
        <div className="caixa-perigo">
          <b>Apagar de vez {n === 1 ? `"${alvo[0].nome}"` : `${n} wikis`}?</b>
          <p className="small" style={{ margin: '6px 0' }}>Some a página, todas as versões e arquivos, as notificações dela (lidas ou não), o progresso de leitura de todos, as visitas e os comentários. Não dá para desfazer. Os links que apontavam para ela deixam de ser links.</p>
          {n > 1 && n <= 12 && <p className="small muted" style={{ margin: '0 0 6px' }}>{alvo.map((p) => p.nome).join(' · ')}</p>}
          {abas.length > 0 && <label className="check small"><input type="checkbox" checked={comAbas} onChange={(e) => setComAbas(e.target.checked)} /> Apagar também as abas ({abas.map((a) => a.nome).join(', ')})</label>}
          <div className="row" style={{ gap: 6, marginTop: 8 }}>
            <input className="input" style={{ width: 180 }} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Digite APAGAR" aria-label="Digite APAGAR para confirmar" />
            <button className="btn perigo" disabled={pend || texto.trim().toUpperCase() !== 'APAGAR'} onClick={confirmar}>{pend ? 'Apagando…' : 'Apagar de vez'}</button>
            <button className="btn" disabled={pend} onClick={() => { setAberto(false); setTexto(''); }}>Cancelar</button>
          </div>
        </div>
      )}
      {msg?.erro && <div className="msg erro" style={{ marginTop: 8 }}>{msg.erro}</div>}
      {msg?.ok && <div className="msg ok" style={{ marginTop: 8 }}>{msg.ok}</div>}
    </div>
  );
}
