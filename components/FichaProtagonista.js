import Link from 'next/link';
import Avatar from './Avatar';
import ProtagonistaForm from './ProtagonistaForm';
import { introducaoDe } from '../lib/protagonistas';
import { tempoDesde } from '../lib/viewer';
import { slugify } from '../lib/slug';

export default function Ficha({ p, w, membros, part, narrador, jogadores, contagem }) {
  const intro = introducaoDe(w, p);
  const j = p.jogador ? membros[p.jogador] : null;
  const pt = part[p.nome];
  return (
    <article id={slugify(p.nome)} className="card ficha-prot">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 20 }}>{p.nome}</h3>
          <div className="small muted" style={{ marginTop: 2 }}>{p.rpg}{p.no_rpg_desde && <> · no RPG {tempoDesde(p.no_rpg_desde)}</>}</div>
        </div>
        {j ? (
          <Link href={`/membros/${p.jogador}`} className="row small" style={{ gap: 8 }}><Avatar perfil={j} /><span><span className="muted">Jogador</span><br /><b>{j.nome}</b></span></Link>
        ) : <span className="small muted">Sem jogador</span>}
      </div>
      {intro.texto ? <p className="ficha-intro">{intro.texto}</p> : <p className="small muted">Ainda sem introdução{intro.pagina ? '' : ' (não há wiki com este nome)'}.</p>}
      <div className="row small" style={{ justifyContent: 'space-between' }}>
        <span className="muted">{pt ? <>{pt.total} {pt.total === 1 ? 'capítulo' : 'capítulos'} · último: <Link className="wl" href={`/biblioteca/${pt.ultimo.id}`}>Capítulo {pt.ultimo.numero}</Link></> : 'Ainda não participou de sessões'}</span>
        {intro.pagina && <Link className="wl" href={`/wiki/${intro.pagina.slug}`}>Ver ficha completa ›</Link>}
      </div>
      {narrador && <ProtagonistaForm p={p} jogadores={jogadores} contagem={contagem} />}
    </article>
  );
}

