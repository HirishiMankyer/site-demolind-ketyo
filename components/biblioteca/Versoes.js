'use client';
import { useTransition, useState } from 'react';
import { useRouter } from 'next/navigation';
import { restaurarCapitulo } from '../../app/acoes/biblioteca';

const data = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
export default function Versoes({ capitulo, versoes, atual, nomes }) {
  const [p, start] = useTransition();
  const [erro, setErro] = useState('');
  const router = useRouter();
  return (
    <>
      <table className="tabela">
        <thead><tr><th>Versão</th><th>Arquivo</th><th>Enviada</th><th>Por</th><th></th></tr></thead>
        <tbody>{[...versoes].reverse().map((v) => (
          <tr key={v.numero}>
            <td><b>{v.numero}</b>{v.numero === atual && <span className="tag cargo">atual</span>}</td>
            <td>{v.nome_arquivo}</td><td>{data(v.enviado_em)}</td><td>{nomes[v.enviado_por] || '—'}</td>
            <td>{v.numero !== atual && <button className="btn" disabled={p} onClick={() => start(async () => { const r = await restaurarCapitulo(capitulo, v.numero); if (r?.erro) setErro(r.erro); else router.refresh(); })}>Restaurar</button>}</td>
          </tr>
        ))}</tbody>
      </table>
      {erro && <div className="msg erro">{erro}</div>}
    </>
  );
}
