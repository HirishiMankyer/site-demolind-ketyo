import Link from 'next/link';
const data = (d) => d ? new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : 'arquivo original';
export default function ListaWikisEquipe({ pages }) {
  return (
    <table className="tabela">
      <thead><tr><th>Página</th><th>Estado</th><th>Versão</th><th>Última versão enviada</th></tr></thead>
      <tbody>{pages.map((p) => {
        const ult = p.versoes[p.versoes.length - 1];
        const rasc = p.versoes.filter((v) => v.rascunho).length;
        return (
          <tr key={p.slug}>
            <td><Link className="wl" href={`/wiki/${p.slug}`}>{p.name}</Link></td>
            <td>{p.estado === 'publicada' ? 'Publicada' : <span className={`tag ${p.estado}`} style={{ marginLeft: 0 }}>{p.estado}</span>}</td>
            <td>{p.versao}{rasc > 0 && <span className="tag rascunho">{rasc} rascunho{rasc > 1 ? 's' : ''}</span>}</td>
            <td>{data(ult.enviadoEm)} · {ult.autor}</td>
          </tr>
        );
      })}</tbody>
    </table>
  );
}
