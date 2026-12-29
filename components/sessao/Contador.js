'use client';
import { fmtContagem } from '../../lib/contagem';
// Bolinha com o número de mensagens não vistas; ao passar o mouse (ou focar), mostra de onde são.
// itens: [{ chave, rotulo, n, grupo? }] — "grupo" separa as linhas por sessão.
const linha = (i) => `${fmtContagem(i.n)} ${i.n === 1 ? 'Mensagem' : 'Mensagens'} ${i.rotulo}`;
export default function Contador({ itens, className = '' }) {
  const vis = (itens || []).filter((i) => i.n);
  const total = vis.reduce((n, i) => n + i.n, 0);
  if (!total) return null;
  const grupos = [...new Set(vis.map((i) => i.grupo || ''))];
  return (
    <span className={`contador ${className}`} tabIndex={0} aria-label={`${total} mensagens não vistas: ` + vis.map(linha).join(', ')}>
      {fmtContagem(total)}
      <span className="contador-tip" role="tooltip">
        {grupos.map((g) => (
          <span key={g} className="contador-grupo">
            {g && grupos.length > 1 && <b className="contador-grupo-tit">{g}</b>}
            {vis.filter((i) => (i.grupo || '') === g).map((i) => <span key={i.chave}>{linha(i)}</span>)}
          </span>
        ))}
      </span>
    </span>
  );
}
