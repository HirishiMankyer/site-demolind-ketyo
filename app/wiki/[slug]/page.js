import Link from 'next/link';
import { notFound } from 'next/navigation';
import { buildTree, pageFolders, lerVersao } from '../../../lib/wiki';
import { listaPastas } from '../../../lib/pastas';
import { wikiDoViewer } from '../../../lib/publico';
import { todasAsPastas } from '../../../lib/pastas';
import NovidadesWiki from '../../../components/NovidadesWiki';
import ApelidosWiki from '../../../components/ApelidosWiki';
import Comentarios from '../../../components/Comentarios';
import WikiReader from '../../../components/WikiReader';
import WikiTree from '../../../components/WikiTree';
import Infobox from '../../../components/Infobox';
import BarraAbas from '../../../components/BarraAbas';
import WikiEquipe from '../../../components/WikiEquipe';
import DefinirLocal from '../../../components/DefinirLocal';
import ContarVisita from '../../../components/ContarVisita';
import { leituraDaPagina, minhasLeituras, marcasDeLeitura } from '../../../lib/leituras';
import { dataPorExtenso } from '../../../lib/datas';

const dataCurta = (d) => d ? new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : null;

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const { w } = await wikiDoViewer();
  const p = w.bySlug[slug];
  return p ? { title: p.name, description: p.summary } : {};
}

export default async function WikiPage({ params, searchParams }) {
  const { slug } = await params;
  const sp = await searchParams;
  const { v, w, equipe, narrador } = await wikiDoViewer();
  const page = w.bySlug[slug];
  if (!page) notFound();

  // A equipe pode abrir uma versão específica (rascunho ou antiga).
  let blocks = page.linked, vista = null, info = page;
  const pedida = equipe && sp?.versao ? Number(sp.versao) : null;
  if (pedida && pedida !== page.versao) {
    vista = await lerVersao(w, page, pedida);
    if (vista) { blocks = vista.linked; info = { ...page, ...vista.data, file: vista.versao.nomeArquivo, versao: vista.versao.numero, enviadoEm: vista.versao.enviadoEm }; }
  }

  const linked = new Set();
  for (const b of blocks) for (const r of b.runs || []) if (r.link) linked.add(r.link);
  const previews = Object.fromEntries([...linked].filter((s) => w.bySlug[s]).map((s) => [s, { name: w.bySlug[s].name, summary: w.bySlug[s].summary }]));
  const citedBy = w.citedBy[page.slug] || [];
  const folders = pageFolders(page, w.conf);
  // datas do site (quando ficou pública / quando a versão pública mudou); páginas antigas usam as do .docx
  const postada = vista ? info.postada : page.publicadaEm ? dataPorExtenso(page.publicadaEm) : info.postada;
  const atualizada = vista ? (info.atualizada || dataCurta(info.enviadoEm)) : page.publicadaEm ? (page.atualizadaEm ? dataPorExtenso(page.atualizadaEm) : '') : info.atualizada;
  const leitura = vista ? { ativo: false } : await leituraDaPagina(w, page, blocks);
  const marcas = marcasDeLeitura(await minhasLeituras(), w.pages);
  // abas: a página principal guarda a barra e a infobox; as abas mostram as mesmas
  const principal = page.abaDe ? w.bySlug[page.abaDe] || page : page;
  // a infobox fica só na aba GERAL (a página principal); as outras abas usam a largura toda
  const ficha = page.abaDe ? null : (vista ? (vista.data.ficha || null) : page.ficha);

  return (
    <div className="wrap">
      <DefinirLocal texto={page.estado === 'publicada' ? `lendo ${page.name}` : 'na Wiki'} />
      {!vista && <ContarVisita slug={page.slug} />}
      <div className="layout">
        <aside className="side"><WikiTree tree={buildTree(w.pages, w.conf)} current={page.slug} marcas={marcas} /></aside>
        <main className="main">
          {page.estado !== 'publicada' && (
            <div className="aviso-equipe">{page.estado === 'oculta' ? 'Wiki oculta: só o Narrador e os editores veem esta página, e o nome dela não vira link para os demais.' : 'Rascunho: só o Narrador e os editores veem esta página.'}</div>
          )}
          {vista && (
            <div className="aviso-equipe row" style={{ justifyContent: 'space-between' }}>
              <span>Você está vendo a <b>versão {vista.versao.numero}</b>{vista.versao.rascunho ? ' (rascunho)' : ''}. A versão atual é a {page.versao}.</span>
              <Link className="btn" href={`/wiki/${page.slug}`}>Voltar para a atual</Link>
            </div>
          )}
          {leitura.desde && (
            <div className="aviso-equipe" style={{ borderColor: '#c4b0f5', background: 'var(--accentBg)', color: 'var(--fg)' }}>
              <b>Atualizada desde sua leitura</b> (você leu a versão {leitura.desde.versao}; agora é a {page.versao}).{' '}
              {leitura.desde.mudou.length ? <>Mudou: {leitura.desde.mudou.map((m, i) => <span key={m.id}>{i > 0 && ', '}<a className="wl" href={`#${m.id === '_inicio' ? '' : m.id}`}>{m.titulo}</a>{m.tipo === 'nova' && ' (nova)'}</span>)}. Sua leitura desta página recomeçou.</> : 'O texto das seções não mudou, mas sua leitura recomeçou.'}
            </div>
          )}
          <div className="small muted">{folders.map((f) => 'Wiki › ' + f.split('/').join(' › ')).join(' · ')}</div>
          <h1 style={{ margin: '6px 0 4px', fontSize: 30, fontWeight: 700, letterSpacing: 1 }}>{page.abaDe ? principal.title : info.title}</h1>
          <BarraAbas abas={principal.abas} atual={page.slug} />
          <div className="small muted" style={{ marginBottom: 16 }}>
            {info.file} · versão {info.versao} {postada && <>· postada em {postada}</>} {atualizada && <>· atualizada em {atualizada}</>}{!vista && <NovidadesWiki slug={page.slug} nome={page.name} notas={page.notas} quando={atualizada} />}
          </div>
          <div className={ficha ? 'wiki-com-ficha' : undefined}>
            {ficha && <Infobox ficha={ficha} slugFoto={principal.slug} temFoto={principal.temFoto} />}
            <div className="wiki-texto"><WikiReader key={`${page.slug}-${info.versao}`} slug={page.slug} blocks={blocks} previews={previews} leitura={leitura} /></div>
          </div>
          <div className="card small" style={{ marginTop: 28 }}>
            <b>Citado em</b>
            <div style={{ marginTop: 6, lineHeight: 1.9 }}>
              {citedBy.length ? citedBy.map((c, i) => <span key={c.slug}>{i > 0 && ' · '}<Link className="wl" href={`/wiki/${c.slug}`}>{c.name}</Link></span>) : <span className="muted">Nenhuma outra página cita esta ainda.</span>}
            </div>
            <ApelidosWiki key={page.aliases.join('|')} slug={page.slug} apelidos={page.aliases} equipe={equipe} />
            <div className="muted" style={{ marginTop: 10 }}>Categorias: {page.categories.join(', ') || '—'}</div>
          </div>
          <Comentarios tipo="wiki" alvo={page.slug} eu={v?.id} equipe={equipe} />
          {equipe && <WikiEquipe slug={page.slug} estado={page.estado} versoes={page.versoes} versaoAtual={page.versao} narrador={narrador} pastasAtuais={folders} pastasForcadas={listaPastas(w.conf.paginas?.[page.name])} nomePagina={page.name} pastas={todasAsPastas(w.conf)} abas={(page.abas || []).filter((a) => a.slug !== page.slug && w.bySlug[a.slug]).map((a) => ({ slug: a.slug, nome: w.bySlug[a.slug].name }))} />}
        </main>
      </div>
    </div>
  );
}
