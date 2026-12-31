import Link from 'next/link';
import { redirect } from 'next/navigation';
import { clienteServidor } from '../../../lib/supabase/server';
import { getViewer, ehNarrador } from '../../../lib/viewer';

export const metadata = { title: 'Registro da equipe · Equipe' };
const quando = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
const NOMES = {
  perfis: 'Membro', contas: 'Conta', moderacao: 'Silêncio', convites: 'Convite', emails_bloqueados: 'E-mail bloqueado', seguranca: 'Modo de emergência / cadastro',
  capitulos: 'Capítulo', capitulo_versoes: 'Versão de capítulo', mensagens: 'Mensagem de sessão', chat_mensagens: 'Mensagem do Chat', comentarios: 'Comentário',
  publicacoes: 'Notícias/Extras', wiki_paginas: 'Wiki', protagonistas: 'Protagonista', denuncias: 'Denúncia', site_textos: 'Textos do site', dk_guard: 'Código D.K Guard', forum_topicos: 'Tópico do Fórum', forum_config: 'Regras do Fórum'
};
const OP = { INSERT: 'criou', UPDATE: 'mudou', DELETE: 'apagou de vez', RECUSAR: 'recusou o cadastro', GERAR: 'gerou', APAGOU_A_PROPRIA: 'apagou a própria conta' };
const CAMPO = { apagada: 'apagada', apagado: 'apagado', apagado_em: 'na lixeira', apagada_em: 'na lixeira', situacao: 'situação', cargo: 'cargo', nome: 'nome', estado: 'estado', modo: 'modo', ativo: 'ativo', texto: 'texto', status: 'status' };
const val = (x) => { if (x === null || x === undefined || x === 'null') return '—'; try { const v = JSON.parse(x); return typeof v === 'string' ? v : JSON.stringify(v); } catch { return String(x); } };

export default async function Registro({ searchParams }) {
  const sp = await searchParams;
  const v = await getViewer();
  if (!ehNarrador(v)) redirect('/equipe');
  const sb = await clienteServidor();
  let q = sb.from('registro_equipe').select('*').order('id', { ascending: false }).limit(300);
  if (sp?.tabela) q = q.eq('tabela', sp.tabela);
  if (sp?.quem) q = q.eq('quem', sp.quem);
  const [{ data: lista, error }, { data: perfis }] = await Promise.all([q, sb.from('perfis').select('id, nome, cargo')]);
  if (error) return <div className="card"><p className="msg erro" style={{ margin: 0 }}>Falta rodar o <b>seguranca.sql</b> no Supabase.</p></div>;
  const nome = Object.fromEntries((perfis || []).map((p) => [p.id, p.nome]));
  const equipe = (perfis || []).filter((p) => ['narrador', 'editor'].includes(p.cargo));
  const filtro = (k, x) => { const u = new URLSearchParams({ ...(sp || {}) }); if (x) u.set(k, x); else u.delete(k); const s = u.toString(); return '/equipe/registro' + (s ? '?' + s : ''); };
  return (
    <section className="card" style={{ display: 'grid', gap: 10 }}>
      <h2 style={{ fontSize: 16, margin: 0 }}>📋 Registro da equipe</h2>
      <p className="small muted" style={{ margin: 0 }}>Tudo de importante que a equipe fez: cargos, contas, silêncios, convites, capítulos apagados ou restaurados, mensagens apagadas, publicações e wikis. Só você vê. Fica guardado por 1 ano.</p>
      <div className="row" style={{ gap: 6 }}>
        <span className="small muted">Quem:</span>
        <Link className="btn" aria-pressed={!sp?.quem} href={filtro('quem', null)}>Todos</Link>
        {equipe.map((p) => <Link key={p.id} className="btn" aria-pressed={sp?.quem === p.id} href={filtro('quem', p.id)}>{p.nome}</Link>)}
      </div>
      <div className="row" style={{ gap: 6 }}>
        <span className="small muted">O quê:</span>
        <Link className="btn" aria-pressed={!sp?.tabela} href={filtro('tabela', null)}>Tudo</Link>
        {Object.entries(NOMES).map(([k, t]) => <Link key={k} className="btn" aria-pressed={sp?.tabela === k} href={filtro('tabela', k)}>{t}</Link>)}
      </div>
      {!lista?.length && <p className="small muted">Nada registrado ainda.</p>}
      <div className="registro-lista">
        {lista?.map((r) => (
          <div key={r.id} className="registro-item">
            <div className="small"><b>{nome[r.quem] || 'Alguém'}</b> {OP[r.op] || r.op} · <b>{NOMES[r.tabela] || r.tabela}</b>{r.dono && r.dono !== r.quem ? <> de <b>{nome[r.dono] || 'membro apagado'}</b></> : null} <span className="muted">· {quando(r.em)}{r.alvo ? ` · #${String(r.alvo).slice(0, 12)}` : ''}</span></div>
            {r.mudou && Object.keys(r.mudou).length > 0 && r.op !== 'DELETE' && (
              <div className="small muted registro-campos">
                {Object.entries(r.mudou).slice(0, 6).map(([k, [a, d]]) => <span key={k}>{CAMPO[k] || k}: {r.op === 'INSERT' ? val(d) : <>{val(a)} → {val(d)}</>}</span>)}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
