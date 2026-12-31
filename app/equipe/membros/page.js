import Link from 'next/link';
import { rotuloCargo } from '../../../lib/cargos';
import Avatar from '../../../components/Avatar';
import MembroForm from '../../../components/MembroForm';
import ModeracaoConta, { Pendente } from '../../../components/ModeracaoConta';
import GuardMembro from '../../../components/GuardMembro';
import AvisosMembro from '../../../components/AvisosMembro';
import TirarDoisFatores from '../../../components/TirarDoisFatores';
import { situacaoDe } from '../../../lib/contas';
import { COLUNAS_PUBLICAS } from '../../../lib/perfis';
import BuscaMembros from '../../../components/BuscaMembros';
import { clienteServidor } from '../../../lib/supabase/server';
import { getViewer, ehNarrador, CARGOS } from '../../../lib/viewer';

export const metadata = { title: 'Membros · Equipe' };
const ORDEM = { narrador: 0, editor: 1, jogador: 2, leitor: 3 };

export default async function EquipeMembros({ searchParams }) {
  const sp = await searchParams;
  const v = await getViewer();
  const sb = await clienteServidor();
  if (!sb || !v) return null;
  const [{ data: perfis }, { data: pres }, { data: hist }, { data: prots }, { data: listaContas }] = await Promise.all([
    sb.from('perfis').select(COLUNAS_PUBLICAS),
    sb.from('presenca').select('*'),
    sb.from('nomes_alterados').select('*').order('em', { ascending: false }).limit(200),
    sb.from('protagonistas').select('id, nome, rpg, jogador').eq('ativo', true).order('nome'),
    sb.from('contas').select('*')
  ]).then((r) => r.map((x) => (x.error ? { data: [] } : x)));
  const contas = Object.fromEntries((listaContas || []).map((k) => [k.perfil, k]));
  const pendentes = (perfis || []).filter((p) => situacaoDe(contas[p.id]) === 'pendente');
  const porId = Object.fromEntries((perfis || []).map((p) => [p.id, p]));
  const presId = Object.fromEntries((pres || []).map((p) => [p.id, p]));
  const lista = [...(perfis || [])].sort((a, b) => ORDEM[a.cargo] - ORDEM[b.cargo] || a.nome.localeCompare(b.nome, 'pt-BR'));
  const narrador = ehNarrador(v);
  const sel = (sp?.m && porId[sp.m]) || null;
  const histSel = sel ? (hist || []).filter((h) => h.perfil === sel.id) : [];
  const { data: com2fa } = narrador ? await sb.rpc('membros_com_2fa') : { data: null };
  const tem2fa = new Set((com2fa || []).map((x) => (typeof x === 'string' ? x : x.membros_com_2fa)));
  const [{ data: avisosSel }, { data: ativosSel }] = sel ? await Promise.all([
    sb.from('avisos_membro').select('*').eq('perfil', sel.id).order('criado_em', { ascending: false }).limit(50),
    sb.rpc('avisos_ativos', { p: sel.id })
  ]) : [{}, {}];
  return (
    <>
      <p className="small muted" style={{ marginTop: 0 }}>
        {narrador ? 'Você pode mudar cargos, o tempo no RPG e escolher os protagonistas (entre os cadastrados na aba Protagonistas).' : 'Editores podem corrigir e travar nomes. Cargos e protagonistas são definidos pelo Narrador.'} Ao trocar o nome de alguém, ele fica travado e o membro é avisado.
      </p>
      {pendentes.length > 0 && (
        <section className="card" style={{ marginBottom: 14, borderColor: '#f59e0b' }}>
          <b>⏳ Esperando aprovação · {pendentes.length}</b>
          <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
            {pendentes.map((m) => (
              <div key={m.id} className="row" style={{ justifyContent: 'space-between', borderTop: '1px solid var(--border)', paddingTop: 8 }}>
                <span><b>{m.nome}</b> <span className="small muted">· cadastro em {new Date(m.criado_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}</span></span>
                <Pendente m={m} narrador={narrador} />
              </div>
            ))}
          </div>
        </section>
      )}
      <div className="equipe-membros">
        <aside className="card" style={{ padding: 10 }}>
          <BuscaMembros membros={lista.map((m) => ({ id: m.id, nome: m.nome, cargo: m.cargo, foto_url: m.foto_url, apelidos: m.apelidos, protagonistas: m.protagonistas }))} atual={sel?.id} />
        </aside>
        <div>
          {!sel ? <div className="card small muted">Escolha um membro na lista ao lado (ou busque pelo nome).</div> : (() => {
            const m = sel, pr = presId[m.id];
            return (
              <div key={m.id} className="card">
                <div className="row" style={{ marginBottom: 10 }}>
                  <Avatar perfil={m} />
                  <Link href={`/membros/${m.id}`} style={{ fontWeight: 600, fontSize: 17 }}>{m.nome}</Link>
                  <span className="tag cargo">{rotuloCargo(m)}</span>
                  {pr?.invisivel && <span className="tag rascunho">invisível</span>}
                  {pr?.ocultar_local && <span className="tag oculta">local oculto</span>}
                  <span className="small muted">{pr?.visto_em ? `visto em ${new Date(pr.visto_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}${pr.local ? ' · ' + pr.local : ''}` : 'ainda não entrou'}</span>
                </div>
                <div className="small muted" style={{ marginBottom: 12 }}>Membro desde {new Date(m.criado_em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}{m.apelidos?.length ? ` · apelidos: ${m.apelidos.join(', ')}` : ''}</div>
                <MembroForm m={m} narrador={narrador} euMesmo={m.id === v.id} protagonistas={prots || []} />
                <ModeracaoConta m={m} conta={contas[m.id]} narrador={narrador} euMesmo={m.id === v.id} podeMexer={narrador || m.cargo !== 'editor'} />
                {m.id !== v.id && <AvisosMembro m={m} avisos={avisosSel || []} ativos={ativosSel || 0} narrador={narrador} podeMexer={narrador || m.cargo !== 'editor'} />}
                {narrador && m.id !== v.id && <GuardMembro m={m} />}
                {narrador && m.id !== v.id && com2fa && <TirarDoisFatores m={m} ativo={tem2fa.has(m.id)} />}
                {histSel.length > 0 && (
                  <div style={{ marginTop: 16 }}>
                    <div className="small" style={{ fontWeight: 600, marginBottom: 6 }}>Nomes alterados pela equipe</div>
                    <table className="tabela"><thead><tr><th>Quando</th><th>Antes</th><th>Depois</th><th>Por</th></tr></thead>
                      <tbody>{histSel.map((h) => <tr key={h.id}><td>{new Date(h.em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}</td><td>{h.nome_anterior}</td><td>{h.nome_novo}</td><td>{porId[h.alterado_por]?.nome || '—'}</td></tr>)}</tbody></table>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </div>
      {!sel && hist?.length > 0 && (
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
