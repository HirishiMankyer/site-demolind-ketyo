import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } from 'docx';
import { clienteServidor, clienteAdmin } from '../../../../../lib/supabase/server';
import { trechos, paragrafos } from '../../../../../lib/fmt';
import { rotuloRpg } from '../../../../../lib/rpgs';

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
  if (!cap || cap.estado !== 'encerrado') return new Response('Não encontrado', { status: 404 });
  const titulo = `${rotuloRpg(cap)} - Capítulo ${String(cap.numero).padStart(2, '0')}${cap.titulo ? ' - ' + cap.titulo : ''}`;
  const pedido = new URL(request.url).searchParams.get('v');
  const n = pedido === 'registro' ? null : Number(pedido) || cap.versao_atual;

  if (n) {
    const { data: v } = await sb.from('capitulo_versoes').select('arquivo, nome_arquivo').eq('capitulo', cap.id).eq('numero', n).maybeSingle();
    if (v) {
      const { data, error } = await clienteAdmin().storage.from('capitulos').download(v.arquivo);
      if (!error) return resposta(Buffer.from(await data.arrayBuffer()), nomeSeguro(v.nome_arquivo || titulo + '.docx'));
    }
  }

  // registro da sessão → .docx
  const { data: msgs } = await sb.from('mensagens').select('tipo, personagem, texto').eq('capitulo', cap.id).eq('canal', 'cena').in('tipo', ['an', 'ap']).order('id').limit(20000);
  const filhos = [
    new Paragraph({ heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, children: [new TextRun(`${rotuloRpg(cap)} · Capítulo ${cap.numero}`)] }),
    ...(cap.titulo ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 360 }, children: [new TextRun({ text: cap.titulo, size: 28 })] })] : [])
  ];
  for (const m of msgs || []) {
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
  return resposta(await Packer.toBuffer(doc), nomeSeguro(`${titulo} (registro da sessão).docx`));
}
