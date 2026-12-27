'use client';
import { trechos, paragrafos, comLinks } from '../../lib/fmt';

// Texto formatado de uma mensagem. Os links abrem a página no painel lateral (onLink).
export default function Texto({ texto, linker, ocultas, onLink, semLinks }) {
  return paragrafos(texto).map((linha, i) => (
    <p key={i} className="msg-p">{comLinks(trechos(linha), semLinks ? null : linker).map((r, k) => {
      let el = r.t;
      if (r.b) el = <strong>{el}</strong>;
      if (r.i) el = <em>{el}</em>;
      if (r.link) return <a key={k} href={`/wiki/${r.link}`} className={ocultas?.has(r.link) ? 'wl oculta' : 'wl'} onClick={(e) => { if (onLink) { e.preventDefault(); onLink(r.link); } }}>{el}</a>;
      return <span key={k}>{el}</span>;
    })}</p>
  ));
}
