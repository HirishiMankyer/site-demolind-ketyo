import 'server-only';
import { clienteServidor } from './supabase/server';
import { lerDocx, linkBlocks } from './wiki';
import { trechos, paragrafos } from './fmt';
import { RPGS } from './agenda';

export async function capitulosEncerrados() {
  const sb = await clienteServidor();
  if (!sb) return [];
  const { data } = await sb.from('capitulos').select('id, rpg, numero, titulo, tipo, revisado, versao_atual, encerrado_em, criado_em')
    .eq('estado', 'encerrado').order('numero');
  return RPGS.map((rpg) => ({ rpg, lista: (data || []).filter((c) => c.rpg === rpg) })).filter((g) => g.lista.length);
}

export async function ultimosNaBiblioteca(n = 4) {
  const sb = await clienteServidor();
  if (!sb) return [];
  const { data } = await sb.from('capitulos').select('id, rpg, numero, titulo, tipo, revisado, encerrado_em').eq('estado', 'encerrado').order('encerrado_em', { ascending: false }).limit(n);
  return data || [];
}

// Registro da sessão como texto de livro: A.N. como narração, A.P. com o nome do protagonista.
export function registroComoBlocos(msgs) {
  const blocks = [];
  for (const m of msgs) {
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

export async function blocosDoCapitulo(w, cap, versoes, msgs) {
  const v = versoes.find((x) => x.numero === cap.versao_atual);
  if (v) {
    try {
      const d = await lerDocx(v.arquivo, 'capitulos');
      return { fonte: 'docx', versao: v, blocks: linkBlocks(d.blocks.filter((b) => b.kind !== 'title'), w.linker, null), titulo: d.title };
    } catch (e) { console.error('capítulo: não consegui ler o .docx', e); }
  }
  return { fonte: 'registro', blocks: linkBlocks(registroComoBlocos(msgs), w.linker, null) };
}
