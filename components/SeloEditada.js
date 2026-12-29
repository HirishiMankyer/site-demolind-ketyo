// "editada em 28/12 às 21:30 · Motivo: …" (sessões, Chat e comentários)
const TZ = 'America/Sao_Paulo';
const quando = (d) => {
  const x = new Date(d);
  return `${x.toLocaleDateString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: x.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })} às ${x.toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })}`;
};
export default function SeloEditada({ em, motivo, palavra = 'editada' }) {
  return (
    <span className="selo-editada">
      ✏️ {palavra}{em ? ` em ${quando(em)}` : ''}{motivo ? <> · <span className="selo-motivo">Motivo: {motivo}</span></> : ''}
    </span>
  );
}

// Campo do motivo, usado em todas as edições
export function CampoMotivo({ valor, setValor, onEnter }) {
  return (
    <input className="input campo-motivo" value={valor || ''} maxLength={200} placeholder="Motivo da edição (opcional, aparece junto do “editada”)"
      onChange={(e) => setValor(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter(); } }} />
  );
}
