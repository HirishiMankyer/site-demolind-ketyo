import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import { clienteServidor } from '../../../../../lib/supabase/server';
import { dataPorExtenso } from '../../../../../lib/datas';

// "O que mudou" da versão atual de uma wiki, em .docx
export async function GET(_req, { params }) {
  const { slug } = await params;
  const sb = await clienteServidor();
  if (!sb) return new Response('Sem conexão.', { status: 500 });
  const { data: p } = await sb.from('wiki_paginas').select('nome, versao_atual, atualizada_pub_em, estado').eq('slug', slug).maybeSingle();
  if (!p) return new Response('Página não encontrada.', { status: 404 });
  const { data: v } = await sb.from('wiki_versoes').select('notas, numero').eq('slug', slug).eq('numero', p.versao_atual).maybeSingle();
  if (!v?.notas) return new Response('Esta atualização não tem notas.', { status: 404 });
  const doc = new Document({
    styles: { default: { document: { run: { font: 'Calibri', size: 24 } } } },
    sections: [{ children: [
      new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: `O que mudou — ${p.nome}`, bold: true, size: 32 })] }),
      new Paragraph({ children: [new TextRun({ text: `Versão ${v.numero}${p.atualizada_pub_em ? ` · atualizada em ${dataPorExtenso(p.atualizada_pub_em)}` : ''}`, italics: true, color: '666666' })], spacing: { after: 240 } }),
      ...v.notas.split('\n').map((l) => new Paragraph({ children: [new TextRun(l.replace(/^\s*[-•]\s*/, '• '))], spacing: { after: 80 } }))
    ] }]
  });
  const buf = await Packer.toBuffer(doc);
  const nome = `O que mudou - ${p.nome}.docx`;
  return new Response(buf, { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(nome)}` } });
}
