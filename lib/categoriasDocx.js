// Lê, no navegador, a linha "Categorias: …" do fim de um .docx, sem abrir o arquivo inteiro na tela.
import JSZip from 'jszip';

const desfazer = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

export async function categoriasDoDocx(arquivo) {
  try {
    const zip = await JSZip.loadAsync(await arquivo.arrayBuffer());
    const xml = await zip.file('word/document.xml')?.async('string');
    if (!xml) return [];
    const paras = xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || [];
    for (let i = paras.length - 1; i >= 0 && i >= paras.length - 40; i--) {
      const texto = desfazer((paras[i].match(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g) || []).map((t) => t.replace(/<[^>]+>/g, '')).join('')).trim();
      if (/^Categorias?\s*:/i.test(texto)) return texto.replace(/^Categorias?\s*:\s*/i, '').split(',').map((c) => c.trim()).filter(Boolean);
    }
    return [];
  } catch { return []; }
}
