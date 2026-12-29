import 'server-only';
import { loadWiki } from './wiki';
import { clienteServidor } from './supabase/server';
import { lerCapituloFiel } from './biblioteca';
import { rotuloRpg } from './rpgs';

const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Trecho com a palavra buscada no meio.
function trecho(texto, q) {
  const t = String(texto || '').replace(/\s+/g, ' ');
  const i = norm(t).indexOf(norm(q));
  if (i < 0) return t.slice(0, 160) + (t.length > 160 ? '…' : '');
  const a = Math.max(0, i - 70), b = Math.min(t.length, i + q.length + 90);
  return (a > 0 ? '…' : '') + t.slice(a, b) + (b < t.length ? '…' : '');
}

function textoDoDocx(blocos) {
  const out = [];
  for (const b of blocos || []) {
    if (b.k === 'p') out.push((b.runs || []).map((r) => r.t || '').join(''));
    else if (b.k === 'tabela') for (const l of b.linhas || []) for (const c of l.celulas || []) out.push(textoDoDocx(c.blocos));
  }
  return out.join('\n');
}

export async function buscarTudo(q, equipe) {
  const n = norm(q);
  if (n.length < 2) return { wikis: [], capitulos: [], mensagens: [], membros: [] };
  const sb = await clienteServidor();
  const vazio = Promise.resolve({ data: [] });
  const [w, caps, msgs, membros] = await Promise.all([
    loadWiki(equipe ? 'equipe' : 'publico'),
    ...(sb ? [
    sb.from('capitulos').select('id, rpg, gaiden_de, numero, titulo, tipo, estado, versao_atual, capitulo_versoes(numero, arquivo)').order('criado_em', { ascending: false }).limit(300),
    sb.from('mensagens').select('id, capitulo, tipo, personagem, texto, criada_em, capitulos(id, rpg, gaiden_de, numero, titulo, tipo, estado)').eq('canal', 'cena').in('tipo', ['an', 'ap']).eq('desfeita', false).eq('apagada', false).ilike('texto', `%${q.replace(/[%_,()]/g, ' ')}%`).order('id', { ascending: false }).limit(40),
    sb.from('perfis').select('id, nome, cargo, foto_url, apelidos, protagonistas').limit(500)] : [vazio, vazio, vazio])
  ]);
  // wikis: nome > apelido > texto
  const wikis = [];
  for (const p of w.pages) {
    const texto = p.blocks.map((b) => b.text || (b.rows || []).flat(2).map((r) => r.t || '').join(' ')).join('\n');
    const nome = norm(p.name), ap = (p.aliases || []).some((a) => norm(a).includes(n));
    const pontos = nome === n ? 100 : nome.includes(n) ? 60 : ap ? 40 : norm(texto).includes(n) ? 10 + Math.min(20, norm(texto).split(n).length) : 0;
    if (pontos) wikis.push({ slug: p.slug, nome: p.name, estado: p.estado, trecho: pontos >= 40 ? p.summary : trecho(texto, q), pontos });
  }
  wikis.sort((a, b) => b.pontos - a.pontos || a.nome.localeCompare(b.nome, 'pt-BR'));
  // capítulos: título e texto do .docx revisado
  const capitulos = [];
  for (const c of caps.data || []) {
    const titulo = `${rotuloRpg(c)} · Capítulo ${c.numero}${c.titulo ? ' · ' + c.titulo : ''}`;
    let pontos = norm(titulo).includes(n) ? 50 : 0, tr = '';
    const v = (c.capitulo_versoes || []).find((x) => x.numero === c.versao_atual);
    if (v && c.estado === 'encerrado') {
      try {
        const d = await lerCapituloFiel(v.arquivo);
        const t = d.secoes.map((s) => textoDoDocx(s.blocos)).join('\n');
        if (norm(t).includes(n)) { pontos += 10 + Math.min(20, norm(t).split(n).length); tr = trecho(t, q); }
      } catch {}
    }
    if (pontos) capitulos.push({ id: c.id, titulo, href: c.tipo === 'narracao' || c.estado === 'encerrado' ? `/biblioteca/${c.id}` : `/sessoes/${c.id}`, trecho: tr, pontos });
  }
  capitulos.sort((a, b) => b.pontos - a.pontos);
  const mensagens = (msgs.data || []).filter((m) => m.capitulos).map((m) => ({
    id: m.id, quem: m.tipo === 'an' ? 'Narrador' : m.personagem, trecho: trecho(m.texto.replace(/\*+/g, ''), q),
    onde: `${rotuloRpg(m.capitulos)} · Capítulo ${m.capitulos.numero}`,
    href: m.capitulos.estado === 'encerrado' ? `/biblioteca/${m.capitulo}` : `/sessoes/${m.capitulo}`
  }));
  const pessoas = (membros.data || []).filter((p) => [p.nome, ...(p.apelidos || []), ...(p.protagonistas || [])].some((x) => norm(x).includes(n))).slice(0, 12);
  return { wikis: wikis.slice(0, 40), capitulos: capitulos.slice(0, 20), mensagens, membros: pessoas };
}
