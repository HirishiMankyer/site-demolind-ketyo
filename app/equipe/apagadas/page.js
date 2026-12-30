import Link from 'next/link';
import { clienteServidor } from '../../../lib/supabase/server';

export const metadata = { title: 'Mensagens apagadas · Equipe' };
const quando = (d) => (d ? new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '—');
const ORIGENS = [['', 'Todas'], ['sessao', 'Sessões'], ['chat', 'Aba Chat'], ['comentario', 'Comentários']];

export default async function Apagadas({ searchParams }) {
  const { origem = '', q = '' } = await searchParams;
  const sb = await clienteServidor();
  let qy = sb.from('apagadas_historico').select('*').order('apagada_em', { ascending: false }).limit(300);
  if (origem) qy = qy.eq('origem', origem);
  if (q.trim()) qy = qy.ilike('texto', `%${q.trim().replace(/[%_]/g, ' ')}%`);
  const [{ data, error }, { data: perfis }] = await Promise.all([qy, sb.from('perfis').select('id, nome')]);
  if (error) return <div className="msg erro">{/apagadas_historico/.test(error.message) ? 'Falta rodar o wiki-datas-e-apagadas.sql no Supabase.' : error.message}</div>;
  const nome = Object.fromEntries((perfis || []).map((p) => [p.id, p.nome]));
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <p className="small muted" style={{ margin: 0 }}>Tudo o que foi apagado nas sessões, na aba Chat e nos comentários, com o texto original. Só o Narrador e os editores veem esta página. (Apagadas antes desta versão do site não têm o texto guardado.)</p>
      <form className="row" action="/equipe/apagadas" style={{ gap: 6 }}>
        {origem && <input type="hidden" name="origem" value={origem} />}
        <input className="input" type="search" name="q" defaultValue={q} placeholder="Buscar no texto apagado…" style={{ flex: '1 1 240px' }} />
        <button className="btn" type="submit">Buscar</button>
      </form>
      <div className="row" style={{ gap: 6 }}>
        {ORIGENS.map(([k, t]) => <Link key={k} className="btn" aria-pressed={origem === k} href={`/equipe/apagadas?origem=${k}${q ? `&q=${encodeURIComponent(q)}` : ''}`}>{t}</Link>)}
      </div>
      {!data?.length && <div className="card small muted">Nada apagado {q ? 'com esse texto' : 'por aqui'}.</div>}
      {data?.map((a) => (
        <div key={a.id} className="card apagada-hist">
          <div className="row small" style={{ justifyContent: 'space-between', gap: 8 }}>
            <span><b>{nome[a.autor] || 'membro'}</b> <span className="muted">· {a.onde}{a.escrita_em ? ` · escrita em ${quando(a.escrita_em)}` : ''}</span></span>
            {a.link && <Link className="wl" href={a.link}>ir para lá</Link>}
          </div>
          <blockquote className="denuncia-trecho">{a.texto || <span className="muted">(sem texto)</span>}{a.imagem && <span className="muted"> · 🖼 tinha uma imagem</span>}</blockquote>
          <div className="small" style={{ marginTop: 6, color: '#be123c' }}>🗑 apagada por <b>{a.apagada_por === a.autor ? 'quem escreveu' : nome[a.apagada_por] || 'equipe'}</b> em {quando(a.apagada_em)}</div>
        </div>
      ))}
    </div>
  );
}
