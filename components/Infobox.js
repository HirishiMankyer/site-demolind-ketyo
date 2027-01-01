import { Runs } from './Blocks';
import { slugify } from '../lib/slug';

// Infobox (ficha) da página: à direita no computador; no topo e recolhível no celular.
// O tema de cores vem do tipo da ficha (ex.: "Personagem Atual" → azul real).
export default function Infobox({ ficha, slugFoto, temFoto, fotoUrl }) {
  const src = fotoUrl || `/api/foto/${slugFoto}`;
  if (!ficha) return null;
  const tema = 'ficha-' + (slugify(ficha.tipo || '') || 'padrao');
  const corpo = (
    <>
      {temFoto && (
        <figure className="ficha-img">
          <a href={src} target="_blank" rel="noreferrer" title="Ver a imagem inteira"><img src={src} alt={ficha.legenda || ficha.titulo} loading="lazy" /></a>
          {ficha.legenda && !/^legenda da imagem/i.test(ficha.legenda) && <figcaption>{ficha.legenda}</figcaption>}
        </figure>
      )}
      {ficha.grupos.map((g, i) => (
        <section key={i} className="ficha-grupo">
          {g.titulo && <h3>{g.titulo}</h3>}
          <dl>
            {g.linhas.map((l, j) => l.rotulo
              ? <div key={j} className="ficha-linha"><dt>{l.rotulo}</dt><dd><Runs runs={l.runs} /></dd></div>
              : <div key={j} className="ficha-inteira"><Runs runs={l.runs} /></div>)}
          </dl>
        </section>
      ))}
    </>
  );
  return (
    <aside className={`ficha ${tema}`} aria-label={`Ficha de ${ficha.titulo}`}>
      <details className="ficha-cel" open>
        <summary className="ficha-titulo">{ficha.titulo}</summary>
        {corpo}
      </details>
    </aside>
  );
}
