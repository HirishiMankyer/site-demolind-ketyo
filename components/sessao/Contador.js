'use client';
// Bolinha com o número de mensagens não vistas; ao passar o mouse (ou focar), mostra de onde são.
export default function Contador({ itens }) {
  const total = itens.reduce((n, i) => n + i.n, 0);
  if (!total) return null;
  return (
    <span className="contador" tabIndex={0} aria-label={`${total} mensagens não vistas: ` + itens.map((i) => `${i.n} ${i.rotulo}`).join(', ')}>
      {total > 99 ? '99+' : total}
      <span className="contador-tip" role="tooltip">
        {itens.filter((i) => i.n).map((i) => <span key={i.chave}><b>{i.n}</b> {i.n === 1 ? 'mensagem' : 'mensagens'} {i.rotulo}</span>)}
      </span>
    </span>
  );
}
