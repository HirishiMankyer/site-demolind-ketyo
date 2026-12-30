'use client';
import { useTransition, useState } from 'react';
import { useRouter } from 'next/navigation';
import { restaurarCapitulo, excluirVersaoCapitulo } from '../../app/acoes/biblioteca';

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
            <td><a className="wl" href={`/api/capitulo/${capitulo}/baixar?v=${v.numero}`} download>{v.nome_arquivo}</a></td><td>{data(v.enviado_em)}</td><td>{nomes[v.enviado_por] || '—'}</td>
            <td className="row" style={{ gap: 6 }}>
              {v.numero !== atual && <button className="btn" disabled={p} onClick={() => start(async () => { const r = await restaurarCapitulo(capitulo, v.numero); if (r?.erro) setErro(r.erro); else router.refresh(); })}>Restaurar</button>}
              <button className="btn danger" disabled={p} onClick={() => { if (confirm(`Mandar a versão ${v.numero} para a Lixeira?${v.numero === atual ? ' Ela é a atual: passa a valer a anterior (ou o registro da sessão).' : ''} Dá para restaurar em Equipe → Lixeira.`)) start(async () => { const r = await excluirVersaoCapitulo(capitulo, v.numero); if (r?.erro) setErro(r.erro); else router.refresh(); }); }}>Excluir</button>
            </td>
          </tr>
        ))}</tbody>
      </table>
      {erro && <div className="msg erro">{erro}</div>}
    </>
  );
}
