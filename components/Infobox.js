import { Runs } from './Blocks';
import { slugify } from '../lib/slug';

// Infobox (ficha) da página: à direita no computador; no topo e recolhível no celular.
// O tema de cores vem do tipo da ficha (ex.: "Personagem Atual" → azul real).
// Clicar no título recolhe ou abre a ficha inteira; clicar no nome de um grupo recolhe ou abre só o grupo.
// `fechada` faz a ficha começar recolhida (usado no painel da sessão, que é estreito).
export default function Infobox({ ficha, slugFoto, temFoto, fotoUrl, fechada = false, compacta = false }) {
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
        <details key={i} className="ficha-grupo" open>
          {g.titulo ? <summary><h3>{g.titulo}</h3></summary> : <summary className="ficha-sem-titulo" />}
          <dl>
            {g.linhas.map((l, j) => l.rotulo
              ? <div key={j} className="ficha-linha"><dt>{l.rotulo}</dt><dd><Runs runs={l.runs} /></dd></div>
              : <div key={j} className="ficha-inteira"><Runs runs={l.runs} /></div>)}
          </dl>
        </details>
      ))}
    </>
  );
  return (
    <aside className={`ficha ${tema} ${compacta ? 'ficha-compacta' : ''}`} aria-label={`Ficha de ${ficha.titulo}`}>
      <details className="ficha-cel" open={!fechada}>
        <summary className="ficha-titulo">{ficha.titulo}</summary>
        {corpo}
      </details>
    </aside>
  );
}
