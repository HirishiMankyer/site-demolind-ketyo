'use client';
// Desenha os blocos lidos pelo docx-fiel com os estilos do Word.
const SERIFA = 'Georgia, "Times New Roman", Cambria, serif';
const px = (pt) => Math.round(pt * 1.3333 * 100) / 100;
const familia = (f) => (f ? `"${f}", ${SERIFA}` : SERIFA);

function marcar(texto, q) {
  if (!q) return texto;
  const i = texto.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return texto;
  return <>{texto.slice(0, i)}<mark>{texto.slice(i, i + q.length)}</mark>{marcar(texto.slice(i + q.length), q)}</>;
}

export function Run({ r, q, midia, larguraMax, alturaMax }) {
  if (r.img) {
    const src = midia(r.img);
    let w = r.w, h = r.h;
    if (larguraMax && w > larguraMax) { h = h * (larguraMax / w); w = larguraMax; }
    if (alturaMax && h > alturaMax) { w = w * (alturaMax / h); h = alturaMax; }
    return <img src={src} alt="" style={{ width: w, height: h, maxWidth: '100%', verticalAlign: 'bottom', objectFit: 'contain' }} loading="lazy" />;
  }
  const s = {
    fontWeight: r.b ? 700 : undefined, fontStyle: r.i ? 'italic' : undefined,
    textDecoration: [r.u && 'underline', r.s && 'line-through'].filter(Boolean).join(' ') || undefined,
    color: r.cor, background: r.fundo, fontSize: r.pt ? px(r.pt) : undefined, fontFamily: r.fonte ? familia(r.fonte) : undefined,
    letterSpacing: r.esp ? r.esp : undefined, textTransform: r.caps ? 'uppercase' : undefined, fontVariant: r.versalete ? 'small-caps' : undefined,
    verticalAlign: r.va === 'superscript' ? 'super' : r.va === 'subscript' ? 'sub' : undefined
  };
  const conteudo = marcar(r.t, q);
  if (r.link) return <a href={`/wiki/${r.link}`} className="wl" data-slug={r.link} style={s} target="_blank" rel="noopener">{conteudo}</a>;
  return <span style={s}>{conteudo}</span>;
}

export function estiloParagrafo(b, { semAntes, semDepois, semPrimeira } = {}) {
  const e = b.e || {};
  const bd = e.bordas || {};
  return {
    margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', tabSize: 4,
    textAlign: e.align, paddingLeft: e.esq || undefined, paddingRight: e.dir || undefined,
    textIndent: semPrimeira ? 0 : e.primeira || undefined,
    paddingTop: semAntes ? 0 : e.antes || 0, paddingBottom: semDepois ? 0 : e.depois || 0,
    lineHeight: e.linhaPx ? `${e.linhaPx}px` : e.linha ? e.linha * 1.17 : 1.17, // Word "simples" ≈ 1,17 da altura da fonte
    background: e.fundo, borderTop: bd.top, borderLeft: bd.left, borderBottom: bd.bottom, borderRight: bd.right,
    fontFamily: familia(b.fonte), fontSize: px(b.pt || 11)
  };
}

export function Paragrafo({ b, q, midia, larguraMax, alturaMax, opc }) {
  const Tag = b.nivel && b.nivel !== 'titulo' ? 'h' + Math.min(6, Number(b.nivel[1]) + 1) : 'p';
  return (
    <Tag style={estiloParagrafo(b, opc)} data-nivel={b.nivel || undefined} className="fiel-p">
      {b.vazio && !b.runs.some((r) => r.img) ? '\u00a0' : b.runs.map((r, i) => <Run key={i} r={r} q={q} midia={midia} larguraMax={larguraMax} alturaMax={alturaMax} />)}
    </Tag>
  );
}

export function Tabela({ b, q, midia, larguraMax }) {
  const total = b.cols.reduce((a, c) => a + c, 0);
  const encolher = larguraMax && total > larguraMax; // tela estreita: colunas proporcionais
  return (
    <table style={{ borderCollapse: 'collapse', tableLayout: 'fixed', width: encolher ? '100%' : total || undefined, maxWidth: '100%', marginLeft: b.align === 'center' || b.align === 'right' ? 'auto' : undefined, marginRight: b.align === 'center' ? 'auto' : undefined }}>
      <colgroup>{b.cols.map((c, i) => <col key={i} style={{ width: encolher ? `${(c / total) * 100}%` : c }} />)}</colgroup>
      <tbody>{b.linhas.map((l, i) => (
        <tr key={i} style={{ height: l.altura }}>
          {l.celulas.map((c, j) => (
            <td key={j} colSpan={c.span > 1 ? c.span : undefined} style={{
              background: c.fundo, verticalAlign: c.va === 'center' ? 'middle' : c.va || 'top',
              borderTop: c.bordas?.top, borderLeft: c.bordas?.left, borderBottom: c.bordas?.bottom, borderRight: c.bordas?.right,
              paddingLeft: encolher ? 2 : b.pad?.esq, paddingRight: encolher ? 2 : b.pad?.dir, overflow: 'hidden', overflowWrap: 'anywhere'
            }}>
              {c.blocos.map((x, k) => (x.k === 'tabela' ? <Tabela key={k} b={x} q={q} midia={midia} /> : <Paragrafo key={k} b={x} q={q} midia={midia} />))}
            </td>
          ))}
        </tr>
      ))}</tbody>
    </table>
  );
}

export function Bloco({ b, q, midia, larguraMax, alturaMax, opc }) {
  if (b.k === 'tabela') return <Tabela b={b} q={q} midia={midia} larguraMax={larguraMax} />;
  if (b.k === 'p') return <Paragrafo b={b} q={q} midia={midia} larguraMax={larguraMax} alturaMax={alturaMax} opc={opc} />;
  return null;
}
