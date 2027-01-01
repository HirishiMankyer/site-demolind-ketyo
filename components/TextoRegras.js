// Mostra o texto das regras: "# " título, "## " seção (faixa colorida), "### " subseção,
// **negrito**, e {{SILENCIAR}} / {{BLOQUEAR}} viram as listas de termos do filtro.
const CORES = ['#3c3489', '#002b80', '#0f766e', '#7c2d12', '#6d28d9', '#334d00', '#9d174d'];

function negrito(linha) {
  return linha.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p));
}

export default function TextoRegras({ texto, termos = {} }) {
  const linhas = String(texto || '').split('\n');
  let sec = 0;
  return (
    <div className="regras-site">
      {linhas.map((l, i) => {
        const t = l.trim();
        if (!t) return <div key={i} className="regras-espaco" />;
        if (t === '{{SILENCIAR}}' || t === '{{BLOQUEAR}}') {
          const lista = termos[t === '{{SILENCIAR}}' ? 'silenciar' : 'bloquear'] || [];
          return (
            <details key={i} className="regras-termos">
              <summary>Ver a lista ({lista.length})</summary>
              <p>{lista.join(', ') || 'Nenhum termo.'}</p>
              <p className="small muted">Variações com pontos, espaços, traços ou números no lugar de letras (como 0 por o, 4 por a ou @ por a) também são barradas.</p>
            </details>
          );
        }
        if (t.startsWith('### ')) return <h4 key={i} className="dk-h3" style={{ background: '#ccddff', borderLeftColor: '#002b80', borderBottomColor: '#002b80' }}>{t.slice(4)}</h4>;
        if (t.startsWith('## ')) { const c = CORES[sec++ % CORES.length]; return <h3 key={i} className="dk-faixa" style={{ background: c, borderLeftColor: '#111' }}>{t.slice(3)}</h3>; }
        if (t.startsWith('# ')) return <h2 key={i} className="regras-titulo">{t.slice(2)}</h2>;
        return <p key={i} className="regras-linha">{negrito(t)}</p>;
      })}
    </div>
  );
}
