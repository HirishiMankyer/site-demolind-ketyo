import 'server-only';
import { clienteServidor } from './supabase/server';
import { lerDocx, linkBlocks, linkRuns } from './wiki';
import { clienteAdmin } from './supabase/server';
import { lerCapituloDocx } from './docx-fiel.js';
import { trechos, paragrafos } from './fmt';
import { agruparCapitulos } from './sessoes';

// Quando o capítulo foi postado e quando chegou a versão revisada (o .docx).
const fmt = (d) => d ? new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(', ', ' às ') : '';
function comDatas(c) {
  const vs = (c.capitulo_versoes || []).map((v) => v.enviado_em).sort();
  const { capitulo_versoes, ...resto } = c;
  return { ...resto, postado: fmt(c.encerrado_em || c.criado_em), revisadoEm: c.revisado && vs.length ? fmt(vs[vs.length - 1]) : '' };
}

export async function capitulosEncerrados() {
  const sb = await clienteServidor();
  if (!sb) return [];
  const { data } = await sb.from('capitulos').select('id, rpg, gaiden_de, numero, titulo, tipo, feito_como, revisado, versao_atual, encerrado_em, criado_em, protagonistas, presentes, capitulo_versoes(numero, enviado_em)')
    .eq('estado', 'encerrado').order('numero');
  return agruparCapitulos((data || []).map(comDatas), Infinity, 'asc');
}

export async function ultimosNaBiblioteca(n = 4) {
  const sb = await clienteServidor();
  if (!sb) return [];
  const { data } = await sb.from('capitulos').select('id, rpg, gaiden_de, numero, titulo, tipo, feito_como, revisado, encerrado_em, criado_em, capitulo_versoes(numero, enviado_em)').eq('estado', 'encerrado').order('encerrado_em', { ascending: false }).limit(n);
  return (data || []).map(comDatas);
}

// Registro da sessão como texto de livro: A.N. como narração, A.P. com o nome do protagonista.
export function registroComoBlocos(msgs) {
  const blocks = [];
  for (const m of msgs) {
    if (m.canal === 'cena' && m.tipo === 'dado') { const runs = [{ t: '🎲 ', i: true }, ...trechos(m.texto).map((r) => ({ ...r, i: true }))]; blocks.push({ kind: 'p', align: 'center', text: runs.map((r) => r.t).join(''), runs }); continue; }
    if (m.canal !== 'cena' || !['an', 'ap'].includes(m.tipo)) continue;
    paragrafos(m.texto).forEach((linha, i) => {
      const runs = trechos(linha);
      if (m.tipo === 'ap' && i === 0) runs.unshift({ t: `${m.personagem}: `, b: true });
      blocks.push({ kind: 'p', text: runs.map((r) => r.t).join(''), runs });
    });
    if (m.tipo === 'ap') blocks.push({ kind: 'p', text: '', runs: [{ t: '\u00a0' }], espaco: true });
  }
  return blocks.filter((b, i, arr) => !(b.espaco && (i === arr.length - 1 || arr[i + 1]?.espaco)));
}

// .docx dos capítulos lidos pelo leitor fiel ao Word (guardados por caminho; cada versão tem o seu)
const fieis = new Map();
export async function lerCapituloFiel(arquivo) {
  if (fieis.has(arquivo)) return fieis.get(arquivo);
  const job = (async () => {
    const { data, error } = await clienteAdmin().storage.from('capitulos').download(arquivo);
    if (error) throw error;
    return lerCapituloDocx(Buffer.from(await data.arrayBuffer()));
  })();
  fieis.set(arquivo, job);
  job.catch(() => fieis.delete(arquivo));
  if (fieis.size > 30) fieis.delete(fieis.keys().next().value);
  return job;
}

// SBS (aba Extras): .docx guardado no bucket "extras", lido igual aos capítulos e com links da wiki
// Imagens de um .docx de Extras (SBS, Especiais)
export async function midiaDeExtra(arquivo) {
  const { data, error } = await clienteAdmin().storage.from('extras').download(arquivo);
  if (error) throw error;
  return (await lerCapituloDocx(Buffer.from(await data.arrayBuffer()))).midia;
}

export async function lerSbs(arquivo, linker) {
  const { data, error } = await clienteAdmin().storage.from('extras').download(arquivo);
  if (error) throw error;
  const d = await lerCapituloDocx(Buffer.from(await data.arrayBuffer()));
  return d.secoes.map((s) => ({ ...s, blocos: linkarFiel(s.blocos, linker) }));
}

// links automáticos nos parágrafos (inclusive dentro das tabelas), sem mexer nas imagens
function linkarFiel(blocos, linker) {
  return blocos.map((b) => {
    if (b.k === 'p') return { ...b, runs: b.runs.flatMap((r) => (r.img || !r.t ? [r] : linkRuns([r], linker, null))) };
    if (b.k === 'tabela') return { ...b, linhas: b.linhas.map((l) => ({ ...l, celulas: l.celulas.map((c) => ({ ...c, blocos: linkarFiel(c.blocos, linker) })) })) };
    return b;
  });
}

export async function blocosDoCapitulo(w, cap, versoes, msgs) {
  const v = versoes.find((x) => x.numero === cap.versao_atual);
  if (v) {
    try {
      const d = await lerCapituloFiel(v.arquivo);
      const secoes = d.secoes.map((s) => ({ ...s, blocos: linkarFiel(s.blocos, w.linker) }));
      const textos = secoes.flatMap((s) => s.blocos).filter((b) => b.k === 'p').flatMap((b) => b.runs);
      return { fonte: 'docx', versao: v, secoes, blocks: [{ kind: 'p', runs: textos.filter((r) => r.link) }] };
    } catch (e) { console.error('capítulo: não consegui ler o .docx', e); }
  }
  return { fonte: 'registro', blocks: linkBlocks(registroComoBlocos(msgs), w.linker, null) };
}
