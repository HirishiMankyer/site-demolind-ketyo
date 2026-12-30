import { notFound, redirect } from 'next/navigation';
import SessaoAoVivo from '../../../components/sessao/SessaoAoVivo';
import DefinirLocal from '../../../components/DefinirLocal';
import { clienteServidor } from '../../../lib/supabase/server';
import { wikiDoViewer } from '../../../lib/publico';
import { rotuloRpg } from '../../../lib/rpgs';
import { capitulosRecentes, membrosMapa, termosDaWiki, jogadoresComProtagonistas } from '../../../lib/sessoes';

export async function generateMetadata({ params }) {
  const { id } = await params;
  const sb = await clienteServidor();
  if (!sb || !/^\d+$/.test(id)) return {};
  const { data } = await sb.from('capitulos').select('rpg, gaiden_de, numero, titulo').eq('id', id).maybeSingle();
  return data ? { title: `${rotuloRpg(data)} · Capítulo ${data.numero}` } : {};
}

export default async function Capitulo({ params }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const sb = await clienteServidor();
  if (!sb) notFound();
  const { data: cap } = await sb.from('capitulos').select('*').eq('id', id).maybeSingle();
  if (!cap) notFound();
  if (cap.tipo === 'narracao') redirect(`/biblioteca/${cap.id}`);
  const [{ data: msgs }, { data: objecoes }, { data: vistos }, { data: protCores }, { v, w, narrador }, recentes, membros] = await Promise.all([
    sb.from('mensagens').select('*').eq('capitulo', cap.id).order('id').limit(5000),
    sb.from('objecoes').select('*').eq('capitulo', cap.id),
    sb.from('vistos').select('perfil, ate, em, canal').eq('capitulo', cap.id).limit(20000),
    sb.from('protagonistas').select('*'),
    wikiDoViewer(), capitulosRecentes(), membrosMapa()
  ]);
  const coresPadrao = Object.fromEntries((protCores || []).filter((p) => p.cor).map((p) => [p.nome, p.cor]));
  const paginas = w.pages.map((p) => ({ slug: p.slug, name: p.name }));
  const { termos, ocultas } = termosDaWiki(w);
  const viewer = v ? { id: v.id, nome: v.perfil.nome, cargo: v.perfil.cargo, protagonistas: v.perfil.protagonistas || [], cores: v.perfil.cores || {}, lembrete: v.perfil.avisos?.lembrete_acao === false ? 0 : (Number(v.perfil.avisos?.lembrete_min) || 2) } : null;
  return (
    <>
      <DefinirLocal texto={`na sessão · ${rotuloRpg(cap)} cap. ${cap.numero}`} />
      <SessaoAoVivo coresPadrao={coresPadrao} capInicial={cap} msgsIniciais={msgs || []} objecoesIniciais={objecoes || []} vistosIniciais={vistos || []} paginas={paginas} viewer={viewer} membros={membros} termos={termos} ocultas={ocultas}
        recentes={recentes} jogadoresDisp={narrador ? await jogadoresComProtagonistas() : []} />
    </>
  );
}
