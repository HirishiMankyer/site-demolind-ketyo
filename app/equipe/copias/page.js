import { redirect } from 'next/navigation';
import { getViewer, ehNarrador } from '../../../lib/viewer';
import { listarBackups } from '../../../lib/backup';
import CopiaAgora, { ConferirCopia } from '../../../components/CopiaAgora';

export const metadata = { title: 'Cópias de segurança · Equipe' };
export const maxDuration = 60;
const tam = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const quando = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });

export default async function Copias() {
  const v = await getViewer();
  if (!ehNarrador(v)) redirect('/equipe');
  const lista = await listarBackups();
  return (
    <section className="card" style={{ display: 'grid', gap: 12 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ fontSize: 16, margin: 0 }}>Cópias de segurança</h2>
        <CopiaAgora />
      </div>
      <p className="small muted" style={{ margin: 0 }}>Uma cópia é feita sozinha todo dia às 4h, com o banco inteiro (membros, wikis, capítulos, mensagens, Chat, comentários, notícias…) e os arquivos (.docx das wikis e capítulos, fotos, imagens do Chat, SBS). Cada cópia é conferida antes de ser guardada; o botão Conferir abre uma cópia antiga e confere de novo. As {10} mais recentes ficam guardadas. Baixe de vez em quando para ter uma cópia no seu computador.</p>
      {!lista.length && <p className="small muted">Nenhuma cópia ainda.</p>}
      <div style={{ display: 'grid', gap: 6 }}>
        {lista.map((b) => (
          <div key={b.nome} className="row" style={{ justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: 6 }}>
            <span><b>{quando(b.em)}</b> <span className="small muted">· {tam(b.tamanho)}</span></span>
            <span className="row" style={{ gap: 6 }}><ConferirCopia nome={b.nome} /><a className="btn" href={`/api/backup/baixar?nome=${encodeURIComponent(b.nome)}`}>Baixar .zip</a></span>
          </div>
        ))}
      </div>
    </section>
  );
}
