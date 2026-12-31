import { buildTree, rotuloPastas } from '../../lib/wiki';
import { wikiDoViewer } from '../../lib/publico';
import { minhasLeituras, marcasDeLeitura, progressoDe } from '../../lib/leituras';
import WikiTree from '../../components/WikiTree';
import WikiSearch from '../../components/WikiSearch';
import Link from 'next/link';
import SeletorWiki from '../../components/SeletorWiki';
import { dataPostada, dataAtualizada } from '../../lib/datas';

export const metadata = { title: 'Wiki' };

export default async function WikiIndex() {
  const { w, equipe } = await wikiDoViewer();
  const tree = buildTree(w.pages, w.conf);
  const leituras = await minhasLeituras();
  const marcas = marcasDeLeitura(leituras, w.pages);
  const lidas = marcas ? Object.values(marcas).filter((m) => m === 'inteira').length : 0;
  const pages = w.pages.map((p) => ({ name: p.name, slug: p.slug, summary: p.summary, estado: p.estado, folder: rotuloPastas(p, w.conf) }));
  // listas do seletor (mudar de categoria não conta como atualização)
  const base = (p, data) => ({ name: p.name, slug: p.slug, summary: p.summary, estado: p.estado, notas: p.notas || null, data });
  const postadas = w.pages.map((p) => ({ p, d: dataPostada(p) })).filter((x) => x.d.valor).sort((a, b) => b.d.valor - a.d.valor).map((x) => base(x.p, x.d.texto));
  const atualizadas = w.pages.map((p) => ({ p, d: dataAtualizada(p) })).filter((x) => x.d).sort((a, b) => b.d.valor - a.d.valor).map((x) => base(x.p, x.d.texto));
  const comLeitura = (p) => ({ ...base(p, dataPostada(p).texto), leitura: marcas?.[p.slug] || 'nunca', pct: leituras?.[p.slug] ? progressoDe(leituras[p.slug]) : 0 });
  const ordemFalta = { parcial: 0, atualizada: 1, nunca: 2 };
  const porNome = (a, b) => a.name.localeCompare(b.name, 'pt-BR');
  const todas = marcas ? w.pages.map(comLeitura) : [];
  const listas = {
    postadas, atualizadas,
    lidas: todas.filter((p) => p.leitura === 'inteira').sort(porNome),
    faltam: todas.filter((p) => p.leitura !== 'inteira').sort((a, b) => ordemFalta[a.leitura] - ordemFalta[b.leitura] || (b.pct - a.pct) || porNome(a, b))
  };
  return (
    <div className="wrap">
      <div className="layout">
        <aside className="side"><WikiTree tree={tree} marcas={marcas} /></aside>
        <main className="main">
          <h1 style={{ margin: '0 0 4px', fontSize: 28 }}>Wiki</h1>
          <p className="muted" style={{ marginTop: 0 }}>{w.pages.length} páginas. Cada página é um arquivo .docx.{marcas && <> Você leu <b>{lidas}</b> de {w.pages.length} por inteiro.</>}</p>
          {equipe && <p className="small" style={{ marginTop: -6 }}><Link className="wl" href="/equipe/wikis">Criar página nova ou ver ocultas e rascunhos</Link></p>}
          <WikiSearch pages={pages} />
          <SeletorWiki listas={listas} logado={!!marcas} />
          <p className="small muted" style={{ marginTop: 12 }}>As outras páginas estão na lista ao lado, por categoria, ou na busca acima.</p>
        </main>
      </div>
    </div>
  );
}
