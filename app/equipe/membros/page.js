import Link from 'next/link';
import Avatar from '../../../components/Avatar';
import MembroForm from '../../../components/MembroForm';
import { clienteServidor } from '../../../lib/supabase/server';
import { getViewer, ehNarrador, CARGOS } from '../../../lib/viewer';

export const metadata = { title: 'Membros · Equipe' };
const ORDEM = { narrador: 0, editor: 1, jogador: 2, leitor: 3 };

export default async function EquipeMembros() {
  const v = await getViewer();
  const sb = await clienteServidor();
  if (!sb || !v) return null;
  const [{ data: perfis }, { data: pres }, { data: hist }, { data: prots }] = await Promise.all([
    sb.from('perfis').select('*'),
    sb.from('presenca').select('*'),
    sb.from('nomes_alterados').select('*').order('em', { ascending: false }).limit(200),
    sb.from('protagonistas').select('id, nome, rpg, jogador').eq('ativo', true).order('nome')
  ]);
  const porId = Object.fromEntries((perfis || []).map((p) => [p.id, p]));
  const presId = Object.fromEntries((pres || []).map((p) => [p.id, p]));
  const lista = [...(perfis || [])].sort((a, b) => ORDEM[a.cargo] - ORDEM[b.cargo] || a.nome.localeCompare(b.nome, 'pt-BR'));
  const narrador = ehNarrador(v);
  return (
    <>
      <p className="small muted" style={{ marginTop: 0 }}>
        {narrador ? 'Você pode mudar cargos, o tempo no RPG e escolher os protagonistas (entre os cadastrados na aba Protagonistas).' : 'Editores podem corrigir e travar nomes. Cargos e protagonistas são definidos pelo Narrador.'} Ao trocar o nome de alguém, ele fica travado e o membro é avisado.
      </p>
      <div style={{ display: 'grid', gap: 12 }}>
        {lista.map((m) => {
          const pr = presId[m.id];
          return (
            <div key={m.id} id={`m-${m.id}`} className="card">
              <div className="row" style={{ marginBottom: 10 }}>
                <Avatar perfil={m} />
                <Link href={`/membros/${m.id}`} style={{ fontWeight: 600 }}>{m.nome}</Link>
                <span className="tag cargo">{CARGOS[m.cargo]}</span>
                {pr?.invisivel && <span className="tag rascunho">invisível</span>}
                {pr?.ocultar_local && <span className="tag oculta">local oculto</span>}
                <span className="small muted">{pr?.visto_em ? `visto em ${new Date(pr.visto_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}${pr.local ? ' · ' + pr.local : ''}` : 'ainda não entrou'}</span>
              </div>
              <MembroForm m={m} narrador={narrador} euMesmo={m.id === v.id} protagonistas={prots || []} />
            </div>
          );
        })}
      </div>
      {hist?.length > 0 && (
        <section className="card" style={{ marginTop: 20 }}>
          <h2 style={{ fontSize: 15, marginTop: 0 }}>Nomes alterados pela equipe</h2>
          <table className="tabela"><thead><tr><th>Quando</th><th>Membro</th><th>Antes</th><th>Depois</th><th>Por</th></tr></thead>
            <tbody>{hist.map((h) => (
              <tr key={h.id}><td>{new Date(h.em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}</td><td>{porId[h.perfil]?.nome}</td><td>{h.nome_anterior}</td><td>{h.nome_novo}</td><td>{porId[h.alterado_por]?.nome || '—'}</td></tr>
            ))}</tbody></table>
        </section>
      )}
    </>
  );
}
