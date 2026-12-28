// "Postado em … · ✅ revisado em …" (ou "registro da sessão, sem revisão")
export default function SituacaoCapitulo({ c }) {
  return (
    <span className="small muted situacao-cap">
      <span>Postado em {c.postado}</span>
      {c.tipo === 'narracao'
        ? <span className="sit ok">✅ narração (revisada)</span>
        : c.revisado
          ? <span className="sit ok">✅ revisado{c.revisadoEm ? ` em ${c.revisadoEm}` : ''}</span>
          : <span className="sit pend">📝 registro da sessão · sem revisão</span>}
    </span>
  );
}
