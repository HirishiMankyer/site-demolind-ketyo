import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } from 'docx';
import { clienteServidor, clienteAdmin } from '../../../../../lib/supabase/server';
import { trechos, paragrafos } from '../../../../../lib/fmt';
import { rotuloRpg } from '../../../../../lib/rpgs';
import { getViewer, ehEquipe } from '../../../../../lib/viewer';

const nomeSeguro = (s) => s.normalize('NFC').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
const resposta = (buf, nome) => new Response(buf, { headers: {
  'content-type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'content-disposition': `attachment; filename="capitulo.docx"; filename*=UTF-8''${encodeURIComponent(nome)}`,
  'cache-control': 'private, no-store'
} });

// Baixa o capítulo em .docx: a versão revisada (o arquivo enviado) ou, se ainda não houver,
// o registro da sessão montado como documento para revisar no Word.
export async function GET(request, { params }) {
  const { id } = await params;
  const sb = await clienteServidor();
  if (!sb || !/^\d+$/.test(id)) return new Response('Não encontrado', { status: 404 });
  const { data: cap } = await sb.from('capitulos').select('*').eq('id', id).maybeSingle();
  const equipe = ehEquipe(await getViewer());
  // capítulo ainda ao vivo: só a equipe exporta (para já ir revisando)
  if (!cap || (cap.estado !== 'encerrado' && !equipe)) return new Response('Não encontrado', { status: 404 });
  const titulo = `${rotuloRpg(cap)} - Capítulo ${String(cap.numero).padStart(2, '0')}${cap.titulo ? ' - ' + cap.titulo : ''}`;
  const sp = new URL(request.url).searchParams;
  const pedido = sp.get('v');
  const formato = ['revisao', 'txt'].includes(sp.get('formato')) ? sp.get('formato') : 'livro';
  const n = pedido === 'registro' || cap.estado !== 'encerrado' ? null : Number(pedido) || cap.versao_atual;

  if (n) {
    const { data: v } = await sb.from('capitulo_versoes').select('arquivo, nome_arquivo').eq('capitulo', cap.id).eq('numero', n).maybeSingle();
    if (v) {
      const { data, error } = await clienteAdmin().storage.from('capitulos').download(v.arquivo);
      if (!error) return resposta(Buffer.from(await data.arrayBuffer()), nomeSeguro(v.nome_arquivo || titulo + '.docx'));
    }
  }

  // registro da sessão → .docx
  const { data: msgs } = await sb.from('mensagens').select('tipo, personagem, texto, autor, criada_em, desfeita').eq('capitulo', cap.id).eq('canal', 'cena').in('tipo', formato === 'livro' ? ['an', 'ap'] : ['an', 'ap', 'dado']).eq('desfeita', false).eq('apagada', false).order('id').limit(20000);
  const hora = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const semMarcas = (t) => t.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1');
  const rotulo = (m) => (m.tipo === 'an' ? 'A.N.' : m.tipo === 'dado' ? '🎲' : `A.P. (${m.personagem || 'protagonista'})`);

  // texto simples: "A.N:" / "A.P (Personagem):" — bom para colar e revisar
  if (formato === 'txt') {
    const linhas = [`${rotuloRpg(cap)} · Capítulo ${cap.numero}${cap.titulo ? ' · ' + cap.titulo : ''}`, `Exportado em ${hora(new Date())}`, ''];
    for (const m of msgs || []) {
      if (m.tipo === 'dado') { linhas.push(`[🎲 ${semMarcas(m.texto)}]`, ''); continue; }
      linhas.push(`${m.tipo === 'an' ? 'A.N:' : `A.P (${m.personagem || 'protagonista'}):`}  [${hora(m.criada_em)}]`, semMarcas(m.texto), '');
    }
    return new Response(linhas.join('\r\n'), { headers: { 'content-type': 'text/plain; charset=utf-8', 'content-disposition': `attachment; filename="sessao.txt"; filename*=UTF-8''${encodeURIComponent(nomeSeguro(`${titulo} (sessão).txt`))}`, 'cache-control': 'private, no-store' } });
  }
  const filhos = [
    new Paragraph({ heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, children: [new TextRun(`${rotuloRpg(cap)} · Capítulo ${cap.numero}`)] }),
    ...(cap.titulo ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 360 }, children: [new TextRun({ text: cap.titulo, size: 28 })] })] : [])
  ];
  for (const m of msgs || []) {
    if (formato === 'revisao') { // cada bloco com a etiqueta A.N./A.P. e o horário, para revisar
      filhos.push(new Paragraph({ spacing: { before: 240, after: 80 }, keepNext: true, children: [
        new TextRun({ text: rotulo(m), bold: true, color: m.tipo === 'an' ? '5B21B6' : m.tipo === 'dado' ? '92400E' : '166534' }),
        new TextRun({ text: `   ${hora(m.criada_em)}`, size: 18, color: '888888' })] }));
      paragrafos(m.texto).forEach((linha) => filhos.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { after: 120, line: 300 },
        children: trechos(linha).map((r) => new TextRun({ text: r.t, bold: !!r.b, italics: !!r.i || m.tipo === 'dado' })) })));
      continue;
    }
    paragrafos(m.texto).forEach((linha, i) => {
      const runs = trechos(linha).map((r) => new TextRun({ text: r.t, bold: !!r.b, italics: !!r.i }));
      if (m.tipo === 'ap' && i === 0) runs.unshift(new TextRun({ text: `${m.personagem}: `, bold: true }));
      filhos.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, indent: { firstLine: 567 }, spacing: { after: 160, line: 300 }, children: runs }));
    });
  }
  const doc = new Document({
    creator: 'Demolind Ketyo', title: titulo,
    styles: {
      default: { document: { run: { font: 'Times New Roman', size: 24 } } },
      paragraphStyles: [{ id: 'Title', name: 'Title', basedOn: 'Normal', next: 'Normal', run: { font: 'Times New Roman', size: 40, bold: true }, paragraph: { spacing: { before: 0, after: 240 }, keepNext: true } }]
    },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1417, right: 1417 } } }, children: filhos }]
  });
  return resposta(await Packer.toBuffer(doc), nomeSeguro(`${titulo} (${formato === 'revisao' ? 'para revisão' : 'registro da sessão'}).docx`));
}
