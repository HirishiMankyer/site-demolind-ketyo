import EnviarVariasDocx from '../../../components/EnviarVariasDocx';
import ListaWikisEquipe from '../../../components/ListaWikisEquipe';
import { loadWiki, pageFolders } from '../../../lib/wiki';
import { todasAsPastas } from '../../../lib/pastas';
import { adminLigado } from '../../../lib/supabase/server';
import { getViewer, ehNarrador } from '../../../lib/viewer';

export const metadata = { title: 'Wikis · Equipe' };

export default async function EquipeWikis() {
  const [w, v] = await Promise.all([loadWiki('equipe'), getViewer()]);
  const fora = w.pages.filter((p) => p.estado !== 'publicada');
  const comRascunho = w.pages.filter((p) => p.estado === 'publicada' && p.versoes.some((x) => x.rascunho));
  const mexidas = w.pages.filter((p) => p.noBanco && p.estado === 'publicada' && !comRascunho.includes(p));
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {!adminLigado && <div className="msg erro">Falta a chave secreta do Supabase (SUPABASE_SECRET_KEY) no Vercel: sem ela, o site não lê as versões enviadas nem as wikis ocultas.</div>}
      <section className="card row" style={{ justifyContent: 'space-between' }}>
        <span><b>Baixar todas as wikis</b> <span className="small muted">· a versão atual de cada uma, em .docx com o nome certo</span></span>
        <span className="row" style={{ gap: 6 }}>
          <a className="btn primary" href="/api/wiki/baixar-todas">Publicadas (.zip)</a>
          <a className="btn" href="/api/wiki/baixar-todas?todas=1">Com ocultas e rascunhos</a>
        </span>
      </section>
      <section className="card">
        <h2 style={{ fontSize: 16, marginTop: 0 }}>Enviar wikis (.docx)</h2>
        <EnviarVariasDocx narrador={ehNarrador(v)} existentes={w.pages.map((p) => ({ slug: p.slug, name: p.name, pastas: p.abaDe ? [] : pageFolders(p, w.conf) }))} conf={{ pastas: w.conf.pastas, subcategorias: w.conf.subcategorias, renomes: w.conf.renomes }} pastas={todasAsPastas(w.conf)} />
      </section>
      <section className="card">
        <h2 style={{ fontSize: 16, marginTop: 0 }}>Ocultas e rascunhos ({fora.length})</h2>
        {fora.length ? <ListaWikisEquipe pages={fora} /> : <p className="small muted" style={{ margin: 0 }}>Nenhuma página oculta ou em rascunho.</p>}
      </section>
      {comRascunho.length > 0 && (
        <section className="card">
          <h2 style={{ fontSize: 16, marginTop: 0 }}>Publicadas com versão nova em rascunho ({comRascunho.length})</h2>
          <ListaWikisEquipe pages={comRascunho} />
        </section>
      )}
      <section className="card">
        <h2 style={{ fontSize: 16, marginTop: 0 }}>Publicadas que já receberam versões pelo site ({mexidas.length})</h2>
        {mexidas.length ? <ListaWikisEquipe pages={mexidas} /> : <p className="small muted" style={{ margin: 0 }}>Nenhuma ainda. As outras {w.pages.length - fora.length} páginas estão na versão original do repositório.</p>}
      </section>
    </div>
  );
}
