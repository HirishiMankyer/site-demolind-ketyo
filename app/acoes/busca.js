'use server';
import { clienteServidor } from '../../lib/supabase/server';
import { rotuloRpg } from '../../lib/rpgs';
import { lerCapituloFiel } from '../../lib/biblioteca';
import { padraoIlike, trechoBusca, contem, normBusca } from '../../lib/textoBusca';

const ROT = { sc: 'Chat S.C.', sp: 'Chat S.P.', objecao: 'Chat da Objeção', privada: 'Privada' };
const rotuloCap = (c) => `${rotuloRpg(c)} · Capítulo ${c.numero}${c.titulo ? ' · ' + c.titulo : ''}`;

// Busca nas mensagens das sessões. estado: todas | ao_vivo | encerradas. Só traz o que a pessoa pode ver.
export async function buscarSessoes({ q, estado = 'todas', capitulo = null, rpg = '' } = {}) {
  const termo = String(q || '').trim().slice(0, 120);
  if (normBusca(termo).length < 2) return { itens: [] };
  const sb = await clienteServidor();
  if (!sb) return { erro: 'Sem conexão com o banco.' };
  let qy = sb.from('mensagens')
    .select('id, capitulo, canal, tipo, personagem, autor, conversa_com, texto, criada_em, capitulos!inner(id, rpg, gaiden_de, numero, titulo, estado, tipo)')
    .in('tipo', ['an', 'ap', 'texto']).eq('desfeita', false).eq('apagada', false)
    .ilike('texto', padraoIlike(termo)).order('id', { ascending: false }).limit(400);
  if (capitulo) qy = qy.eq('capitulo', Number(capitulo));
  if (estado === 'ao_vivo') qy = qy.neq('capitulos.estado', 'encerrado');
  if (estado === 'encerradas') qy = qy.eq('capitulos.estado', 'encerrado');
  if (rpg) qy = qy.eq('capitulos.rpg', rpg);
  const [{ data, error }, { data: perfis }] = await Promise.all([qy, sb.from('perfis').select('id, nome')]);
  if (error) return { erro: error.message };
  const nomes = Object.fromEntries((perfis || []).map((p) => [p.id, p.nome]));
  const itens = (data || []).filter((m) => contem(m.texto, termo)).slice(0, 80).map((m) => ({
    id: m.id, capitulo: m.capitulo,
    onde: rotuloCap(m.capitulos), aoVivo: m.capitulos.estado !== 'encerrado',
    canal: m.canal === 'cena' ? (m.tipo === 'an' ? 'A.N.' : 'A.P.') : ROT[m.canal] + (m.canal === 'privada' && m.conversa_com ? ' · ' + (nomes[m.conversa_com] || 'membro') : ''),
    quem: m.canal === 'cena' ? (m.tipo === 'an' ? 'Narrador' : m.personagem || nomes[m.autor]) : nomes[m.autor] || 'Membro',
    trecho: trechoBusca(m.texto, termo), em: m.criada_em,
    href: `/sessoes/${m.capitulo}?m=${m.id}`
  }));
  return { itens, mais: (data || []).length >= 400 };
}

function paragrafosDocx(blocos, out = []) {
  for (const b of blocos || []) {
    if (b.k === 'p') { const t = (b.runs || []).map((r) => r.t || '').join(''); if (t.trim()) out.push(t); }
    else if (b.k === 'tabela') for (const l of b.linhas || []) for (const c of l.celulas || []) paragrafosDocx(c.blocos, out);
  }
  return out;
}

// Busca na Biblioteca: no .docx revisado (quando existe) ou no registro da sessão (cena).
export async function buscarBiblioteca({ q, rpg = '' } = {}) {
  const termo = String(q || '').trim().slice(0, 120);
  if (normBusca(termo).length < 2) return { itens: [] };
  const sb = await clienteServidor();
  if (!sb) return { erro: 'Sem conexão com o banco.' };
  let qc = sb.from('capitulos').select('id, rpg, gaiden_de, numero, titulo, estado, versao_atual, capitulo_versoes(numero, arquivo)').eq('estado', 'encerrado').order('numero', { ascending: false }).limit(400);
  if (rpg) qc = qc.eq('rpg', rpg);
  const { data: caps, error } = await qc;
  if (error) return { erro: error.message };
  const comDocx = (caps || []).filter((c) => (c.capitulo_versoes || []).some((v) => v.numero === c.versao_atual));
  const semDocx = (caps || []).filter((c) => !comDocx.includes(c));
  const itens = [];
  // .docx revisados
  await Promise.all(comDocx.map(async (c) => {
    const v = c.capitulo_versoes.find((x) => x.numero === c.versao_atual);
    try {
      const d = await lerCapituloFiel(v.arquivo);
      const ps = d.secoes.flatMap((s) => paragrafosDocx(s.blocos));
      let n = 0;
      ps.forEach((p, i) => {
        if (n >= 6 || !contem(p, termo)) return;
        n++;
        itens.push({ id: `d${c.id}-${i}`, capitulo: c.id, numero: c.numero, onde: rotuloCap(c), canal: 'Versão revisada', trecho: trechoBusca(p, termo),
          href: `/biblioteca/${c.id}?t=${encodeURIComponent(trechoBusca(p, termo, 25, 35).replace(/…/g, '').trim())}&q=${encodeURIComponent(termo)}` });
      });
    } catch {}
  }));
  // registro das sessões ainda sem .docx
  if (semDocx.length) {
    const { data: msgs } = await sb.from('mensagens').select('id, capitulo, tipo, personagem, texto')
      .in('capitulo', semDocx.map((c) => c.id)).eq('canal', 'cena').in('tipo', ['an', 'ap']).eq('desfeita', false).eq('apagada', false)
      .ilike('texto', padraoIlike(termo)).order('id').limit(400);
    const porId = Object.fromEntries(semDocx.map((c) => [c.id, c]));
    for (const m of (msgs || []).filter((x) => contem(x.texto, termo))) {
      const c = porId[m.capitulo];
      itens.push({ id: 'm' + m.id, capitulo: c.id, numero: c.numero, onde: rotuloCap(c), canal: m.tipo === 'an' ? 'A.N.' : 'A.P.', quem: m.tipo === 'an' ? 'Narrador' : m.personagem,
        trecho: trechoBusca(m.texto, termo), href: `/biblioteca/${c.id}?t=${encodeURIComponent(trechoBusca(m.texto, termo, 25, 35).replace(/…/g, '').trim())}&q=${encodeURIComponent(termo)}` });
    }
  }
  itens.sort((a, b) => a.onde.localeCompare(b.onde, 'pt-BR', { numeric: true }) || 0);
  return { itens: itens.slice(0, 120) };
}
