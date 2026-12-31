import { FEITO, DICA_FEITO, feitoDe } from '../../../lib/feito';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import WikiReader from '../../../components/WikiReader';
import LeitorCapituloCliente from '../../../components/capitulo/LeitorCapituloCliente';
import EnviarCapitulo from '../../../components/biblioteca/EnviarCapitulo';
import Versoes from '../../../components/biblioteca/Versoes';
import ChatsCapitulo from '../../../components/biblioteca/ChatsCapitulo';
import EditarCapitulo from '../../../components/biblioteca/EditarCapitulo';
import DefinirLocal from '../../../components/DefinirLocal';
import { clienteServidor } from '../../../lib/supabase/server';
import { wikiDoViewer } from '../../../lib/publico';
import Comentarios from '../../../components/Comentarios';
import Exportar from '../../../components/sessao/Exportar';
import { nomesProtagonistas } from '../../../lib/protagonistas';
import { blocosDoCapitulo } from '../../../lib/biblioteca';
import { membrosMapa, proximosNumeros } from '../../../lib/sessoes';
import { rotuloRpg } from '../../../lib/rpgs';

export async function generateMetadata({ params }) {
  const { id } = await params;
  const sb = await clienteServidor();
  if (!sb || !/^\d+$/.test(id)) return {};
  const { data } = await sb.from('capitulos').select('rpg, gaiden_de, numero, titulo').eq('id', id).maybeSingle();
  return data ? { title: `${rotuloRpg(data)} · Capítulo ${data.numero}${data.titulo ? ' · ' + data.titulo : ''}` } : {};
}

export default async function CapituloBiblioteca({ params }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const sb = await clienteServidor();
  if (!sb) notFound();
  const { data: cap } = await sb.from('capitulos').select('*').eq('id', id).maybeSingle();
  if (!cap || cap.estado !== 'encerrado') notFound();
  const [{ data: versoes }, { data: msgs }, { v, w, narrador, equipe }, membros, { data: vizinhos }] = await Promise.all([
    sb.from('capitulo_versoes').select('*').eq('capitulo', cap.id).order('numero'),
    sb.from('mensagens').select('*').eq('capitulo', cap.id).in('canal', ['cena', 'sc', 'sp']).eq('apagada', false).order('id').limit(10000),
    wikiDoViewer(), membrosMapa(),
    (cap.gaiden_de ? sb.from('capitulos').select('id, numero').eq('rpg', cap.rpg).eq('gaiden_de', cap.gaiden_de) : sb.from('capitulos').select('id, numero').eq('rpg', cap.rpg).is('gaiden_de', null)).eq('estado', 'encerrado').order('numero')
  ]);
  const conteudo = await blocosDoCapitulo(w, cap, versoes || [], msgs || []);
  const linked = new Set();
  for (const b of conteudo.blocks) for (const r of b.runs || []) if (r.link) linked.add(r.link);
  const previews = Object.fromEntries([...linked].filter((s) => w.bySlug[s]).map((s) => [s, { name: w.bySlug[s].name, summary: w.bySlug[s].summary }]));
  const i = (vizinhos || []).findIndex((c) => c.id === cap.id);
  const ant = vizinhos?.[i - 1], prox = vizinhos?.[i + 1];
  const nomes = Object.fromEntries(Object.entries(membros).map(([k, m]) => [k, m.nome]));
  const sc = (msgs || []).filter((m) => m.canal === 'sc');
  const sp = (msgs || []).filter((m) => m.canal === 'sp');
  return (
    <div className="wrap">
      <DefinirLocal texto={`na Biblioteca · ${rotuloRpg(cap)} cap. ${cap.numero}`} />
      <div className="small muted"><Link href="/biblioteca">Biblioteca</Link> › {rotuloRpg(cap)}</div>
      <h1 style={{ margin: '6px 0 4px', fontSize: 28 }}>Capítulo {cap.numero}{cap.titulo ? ` · ${cap.titulo}` : ''}</h1>
      <div className="small muted" style={{ marginBottom: 14 }}>
        <span className={`tag feito-${feitoDe(cap)}`} title={DICA_FEITO[feitoDe(cap)]} style={{ marginLeft: 0 }}>{FEITO[feitoDe(cap)]}</span>{' '}
        {conteudo.fonte === 'docx' ? `${conteudo.versao.nome_arquivo} · versão ${conteudo.versao.numero}` : 'Registro da sessão, tal como aconteceu'}
        {cap.tipo === 'sessao' && cap.protagonistas?.length > 0 && <> · Protagonistas: {cap.protagonistas.map((p) => p.nome).join(', ')}</>}
        {cap.tipo === 'sessao' && <> · <Link className="wl" href={`/sessoes/${cap.id}`}>abrir a sessão</Link></>}
      </div>
      <div className="row" style={{ marginBottom: 14 }}>
        <a className="btn" href={`/api/capitulo/${cap.id}/baixar`} download>{conteudo.fonte === 'docx' ? 'Baixar .docx' : 'Baixar o registro em .docx'}</a>
        {equipe && cap.tipo === 'sessao' && <Exportar capitulo={cap.id} />}
      </div>
      {conteudo.fonte === 'registro' && <div className="aviso-equipe" style={{ borderColor: 'var(--border)', background: 'var(--surf)', color: 'var(--fg2)' }}>A versão revisada deste capítulo ainda não foi publicada. Até lá, as mensagens ainda podem ser editadas (com a aprovação do Narrador) na página da sessão.</div>}
      {conteudo.fonte === 'docx' ? (
        <LeitorCapituloCliente key={`${cap.id}-${conteudo.versao.numero}`} capId={cap.id} versao={conteudo.versao.numero} chave={`cap-${cap.id}-${conteudo.versao.numero}`} secoes={conteudo.secoes} previews={previews} />
      ) : conteudo.blocks.length ? (
        <WikiReader key={`${cap.id}-${conteudo.versao?.numero || 'r'}`} slug={`cap-${cap.id}-${conteudo.versao?.numero || 'r'}`} blocks={conteudo.blocks} previews={previews} leitura={{ ativo: false }} chaveModo="dk-modo-cap" modoPadrao="livro" />
      ) : <div className="card small muted">Este capítulo não tem A.N. nem A.P.</div>}
      <div className="row" style={{ justifyContent: 'space-between', marginTop: 18 }}>
        {ant ? <Link className="btn" href={`/biblioteca/${ant.id}`}>‹ Capítulo {ant.numero}</Link> : <span />}
        {prox && <Link className="btn" href={`/biblioteca/${prox.id}`}>Capítulo {prox.numero} ›</Link>}
      </div>
      {cap.tipo === 'sessao' && <ChatsCapitulo sc={sc} sp={sp} membros={membros} />}
      <Comentarios tipo="capitulo" alvo={cap.id} eu={v?.id} equipe={equipe} />
      {narrador && (
        <section className="card" style={{ marginTop: 24, display: 'grid', gap: 16 }}>
          <b>Narrador: dados do capítulo</b>
          <EditarCapitulo cap={cap} proximos={await proximosNumeros()} protagonistas={await nomesProtagonistas()} />
          <b>Narrador: versões deste capítulo</b>
          <EnviarCapitulo modo="revisao" capitulo={cap.id} rpgCap={cap.rpg} numeroCap={cap.numero} feitoCap={feitoDe(cap)} />
          {versoes?.length > 0 && <Versoes capitulo={cap.id} versoes={versoes} atual={cap.versao_atual} nomes={nomes} />}
        </section>
      )}
    </div>
  );
}
