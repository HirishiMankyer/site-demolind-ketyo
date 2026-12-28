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
    <article id={slugify(p.nome)} className="card ficha-prot" style={p.cor ? { borderTop: `4px solid ${p.cor}` } : undefined}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'nowrap' }}>
        {intro.pagina?.temFoto && <img className="foto-prot" src={`/api/foto/${intro.pagina.slug}`} alt={`Retrato de ${p.nome}`} loading="lazy" />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3 style={{ margin: 0, fontSize: 20, color: p.cor || undefined }}>{p.nome}</h3>
          <div className="small muted" style={{ marginTop: 2 }}>{p.rpg}{p.no_rpg_desde && <> · no RPG {tempoDesde(p.no_rpg_desde)}</>}</div>
          <div className="small" style={{ marginTop: 8 }}>
            {j ? <Link href={`/membros/${p.jogador}`} className="row" style={{ gap: 6, width: 'fit-content' }}><Avatar perfil={j} /><span><span className="muted">Jogador:</span> <b>{j.nome}</b></span></Link> : <span className="muted">Sem jogador</span>}
          </div>
        </div>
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

