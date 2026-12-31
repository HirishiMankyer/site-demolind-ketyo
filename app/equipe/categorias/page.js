import { loadWiki, pageFolders, categoriasAtuais } from '../../../lib/wiki';
import { getViewer, ehNarrador } from '../../../lib/viewer';
import { prefixos, todasAsPastas } from '../../../lib/pastas';
import EditorCategorias from '../../../components/EditorCategorias';
import MoverVarias from '../../../components/MoverVarias';

export const metadata = { title: 'Categorias da Wiki · Equipe' };

export default async function Categorias() {
  const [v, w, conf] = await Promise.all([getViewer(), loadWiki('equipe'), categoriasAtuais()]);
  const contagem = {};
  const docx = new Set();
  for (const p of w.pages) {
    const pre = new Set(pageFolders(p, w.conf).flatMap(prefixos)); // a página conta uma vez em cada pasta
    for (const x of pre) contagem[x] = (contagem[x] || 0) + 1;
    for (const c of p.categories || []) docx.add(c);
  }
  // pastas que aparecem nas páginas mas não estão na lista (vêm de uma categoria nova num .docx)
  const extras = [...new Set(w.pages.flatMap((p) => pageFolders(p, w.conf).map((f) => f.split('/')[0])))].filter((x) => !conf.pastas.includes(x));
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {!ehNarrador(v) && <div className="msg erro">Só o Narrador muda as categorias.</div>}
      {extras.length > 0 && <div className="aviso-equipe">Há páginas em categorias que não estão na lista: <b>{extras.join(', ')}</b>. Adicione com o mesmo nome para escolher a posição, ou mude a pasta dessas páginas.</div>}
      {ehNarrador(v) && <MoverVarias paginas={w.pages.map((p) => ({ nome: p.name, slug: p.slug, pastas: pageFolders(p, w.conf), fixa: !!w.conf.paginas?.[p.name] })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))}
        pastas={todasAsPastas(w.conf)} />}
      {ehNarrador(v) && <EditorCategorias key={JSON.stringify(conf)} inicial={conf} contagem={contagem} docxCats={[...docx].sort((a, b) => a.localeCompare(b, 'pt-BR'))} />}
    </div>
  );
}
