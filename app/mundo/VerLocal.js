import { notFound } from 'next/navigation';
import { getViewer, ehEquipe } from '../../lib/viewer';
import { clienteServidor } from '../../lib/supabase/server';
import { carregarMundo, relogioMundo, comoMundo } from '../../lib/mundo';
import MundoCliente from '../../components/mundo/MundoCliente';

// Um lugar do Mundo (ou a raiz, sem id): mapa com os lugares de dentro, descrição e, para a Equipe, o editor e o painel de teste
export default async function VerLocal({ id = null }) {
  const v = await getViewer();
  const equipe = ehEquipe(v);
  const rel = await relogioMundo(equipe);
  const sb = await clienteServidor();
  const m = await carregarMundo(sb, { comoMembro: rel.comoMembro });
  if (m.erro) return <div className="wrap"><div className="msg erro">{m.erro}</div></div>;
  const local = id != null ? m.byId[id] : null;
  if (id != null && !local) notFound();
  const como = await comoMundo(sb, v, equipe);
  let visitados = [];
  if (v) {
    if (local) {
      const { error } = await sb.rpc('mundo_visitar', { p_local: local.id, p_como: como.como });
      if (error) await sb.from('mundo_visitas').upsert({ perfil: v.id, local: local.id }, { onConflict: 'perfil,local', ignoreDuplicates: true });
    }
    const { data } = await sb.from('mundo_visitas').select('local').eq('perfil', v.id);
    visitados = (data || []).map((x) => x.local);
  }
  const filhos = m.filhos(local?.id ?? null);
  // objetos e NPCs deste lugar (a raiz do Mundo não tem)
  let objetos = [], npcs = [], conversas = [];
  if (local) {
    const [o, n] = await Promise.all([
      sb.from('mundo_objetos').select('*').eq('local', local.id).order('ordem').order('nome'),
      sb.from('mundo_npcs').select('id, nome, icone, descricao, posicao, estado, ordem, fala_inicial').eq('local', local.id).order('ordem').order('nome')
    ]);
    const cv = await sb.rpc('mundo_conversas_do_local', { p_local: local.id, p_como: como.como, p_hora: rel.teste ? rel.agora.toISOString() : null });
    conversas = (cv.data || []).filter((x) => !rel.comoMembro || x.estado === 'publicado');
    objetos = (o.data || []).filter((x) => !rel.comoMembro || x.estado === 'publicado');
    npcs = (n.data || []).filter((x) => !rel.comoMembro || x.estado === 'publicado');
  }
  // para "mover para": todos os lugares, menos este e os que estão dentro dele
  const dentro = new Set();
  if (local) { const marcar = (x) => { dentro.add(x); m.filhos(x).forEach((f) => marcar(f.id)); }; marcar(local.id); }
  const destinos = m.locais.filter((l) => !dentro.has(l.id)).map((l) => ({ id: l.id, rotulo: m.caminho(l.id).map((x) => x.nome).join(' › ') }));
  return (
    <MundoCliente
      local={local}
      caminho={local ? m.caminho(local.id) : []}
      filhos={filhos}
      netos={Object.fromEntries(filhos.map((f) => [f.id, m.filhos(f.id).length]))}
      visitados={visitados}
      equipe={equipe}
      relogio={{ iso: rel.agora.toISOString(), teste: rel.teste, turno: rel.turno, hora: rel.hora, minuto: rel.minuto, dia: rel.dia, data: rel.data, comoMembro: !!rel.comoMembro }}
      destinos={destinos}
      objetos={objetos}
      npcs={npcs}
      como={como}
      conversas={conversas}
      logado={!!v}
    />
  );
}
