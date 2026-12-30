import { clienteServidor } from '../../../lib/supabase/server';
import { getViewer, ehNarrador } from '../../../lib/viewer';
import { rotuloRpg } from '../../../lib/rpgs';
import ItemLixeira from '../../../components/ItemLixeira';

export const metadata = { title: 'Lixeira · Equipe' };
const quando = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });

export default async function Lixeira() {
  const v = await getViewer();
  if (!ehNarrador(v)) return <div className="msg erro">Só o Narrador vê a lixeira.</div>;
  const sb = await clienteServidor();
  const [{ data, error }, { data: perfis }] = await Promise.all([sb.rpc('lixeira'), sb.from('perfis').select('id, nome')]);
  if (error) return <div className="msg erro">{/lixeira/.test(error.message) ? 'Falta rodar o lixeira.sql no Supabase.' : error.message}</div>;
  const nome = Object.fromEntries((perfis || []).map((p) => [p.id, p.nome]));
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <p className="small muted" style={{ margin: 0 }}>Capítulos e versões revisadas que foram excluídos ficam aqui. <b>Restaurar</b> devolve tudo como estava: mensagens da cena e dos chats, comentários, "visto por", datas e arquivos. <b>Apagar de vez</b> não tem volta.</p>
      {!data?.length && <div className="card small muted">A lixeira está vazia.</div>}
      {data?.map((i) => (
        <ItemLixeira key={i.tipo + i.id + '-' + (i.numero || '')} item={i}
          rotulo={`${rotuloRpg(i)} · Capítulo ${i.tipo === 'capitulo' ? i.numero : ''}${i.titulo ? ' · ' + i.titulo : ''}`.replace('Capítulo  ·', 'Capítulo ·')}
          quando={quando(i.apagado_em)} quem={nome[i.apagado_por]} />
      ))}
    </div>
  );
}
