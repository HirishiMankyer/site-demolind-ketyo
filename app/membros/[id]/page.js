import Link from 'next/link';
import { rotuloCargo } from '../../../lib/cargos';
import BotaoDenunciar from '../../../components/BotaoDenunciar';
import { notFound } from 'next/navigation';
import FotoAmpliavel from '../../../components/FotoAmpliavel';
import { clienteServidor } from '../../../lib/supabase/server';
import { CARGOS, tempoDesde, getViewer, ehEquipe } from '../../../lib/viewer';
import { COLUNAS_PUBLICAS } from '../../../lib/perfis';

export default async function PerfilMembro({ params }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const sb = await clienteServidor();
  if (!sb) notFound();
  const { data: m } = await sb.from('perfis').select(COLUNAS_PUBLICAS).eq('id', id).maybeSingle();
  if (!m) notFound();
  // a idade só aparece se a pessoa deixou (ou para ela mesma e a equipe)
  const { data: idade } = await sb.rpc('idade_de', { p: id });
  m.idade = idade ?? null;
  const v = await getViewer();
  const desde = new Date(m.criado_em).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <div className="card">
        <div className="row" style={{ gap: 18, flexWrap: 'nowrap', alignItems: 'flex-start' }}>
          <FotoAmpliavel perfil={m} />
          <div style={{ minWidth: 0 }}>
            <h1 style={{ fontSize: 26, margin: '4px 0 6px' }}>{m.nome}</h1>
            <div className="row small"><span className="tag cargo" style={{ marginLeft: 0 }}>{rotuloCargo(m)}</span><span className="muted">membro desde {desde}</span>{v && v.id !== m.id && <BotaoDenunciar tipo="perfil" alvo={m.id} rotulo="🚩 Denunciar perfil" />}</div>
            {m.apelidos?.length > 0 && <div className="small" style={{ marginTop: 8 }}><span className="muted">Apelidos:</span> {m.apelidos.join(', ')}</div>}
            {m.idade && <div className="small" style={{ marginTop: 4 }}><span className="muted">Idade:</span> {m.idade} anos</div>}
          </div>
        </div>
        {(m.cargo === 'jogador' || m.protagonistas?.length > 0) && (
          <div className="card" style={{ marginTop: 16, background: 'var(--bg)' }}>
            <div className="small muted">No RPG</div>
            <div style={{ marginTop: 4 }}><b>{m.protagonistas?.length ? m.protagonistas.join(', ') : 'Protagonista ainda não definido'}</b>{m.no_rpg_desde && <span className="muted small"> · {tempoDesde(m.no_rpg_desde)}</span>}</div>
          </div>
        )}
        {m.descricao && <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6, marginBottom: 0 }}>{m.descricao}</p>}
        <div className="row" style={{ marginTop: 16 }}>
          {v?.id === m.id && <Link className="btn" href="/conta">Editar meu perfil</Link>}
          {ehEquipe(v) && v.id !== m.id && <Link className="btn" href={`/equipe/membros?m=${m.id}`}>Gerenciar no painel da equipe</Link>}
        </div>
      </div>
    </div>
  );
}
