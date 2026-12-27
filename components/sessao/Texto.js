'use client';
import { trechos, paragrafos, comLinks } from '../../lib/fmt';

export default function Texto({ texto, linker, ocultas }) {
  return paragrafos(texto).map((linha, i) => (
    <p key={i} className="msg-p">{linha === '' ? '\u00a0' : comLinks(trechos(linha), linker).map((r, k) => {
      let el = r.t;
      if (r.b) el = <strong>{el}</strong>;
      if (r.i) el = <em>{el}</em>;
      if (r.link) return <a key={k} href={`/wiki/${r.link}`} target="_blank" rel="noopener" className={ocultas?.has(r.link) ? 'wl oculta' : 'wl'}>{el}</a>;
      return <span key={k}>{el}</span>;
    })}</p>
  ));
}
