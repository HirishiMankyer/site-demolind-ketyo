import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { NextResponse } from 'next/server';
import { getViewer, ehEquipe } from '../../../../lib/viewer';
import { clienteAdmin } from '../../../../lib/supabase/server';
import { loadWiki } from '../../../../lib/wiki';

export const maxDuration = 60;

// Um .zip com a versão atual de cada wiki, com o nome certo (Reiki.docx…), pronto para pôr no Drive.
// ?todas=1 inclui ocultas e rascunhos (numa pasta à parte).
export async function GET(request) {
  const v = await getViewer();
  if (!ehEquipe(v)) return NextResponse.json({ erro: 'Apenas a equipe.' }, { status: 403 });
  const sb = clienteAdmin();
  if (!sb) return NextResponse.json({ erro: 'Falta a chave secreta do Supabase no Vercel.' }, { status: 503 });
  const todas = new URL(request.url).searchParams.get('todas') === '1';
  const w = await loadWiki('equipe');
  const zip = new JSZip();
  for (const p of w.pages) {
    if (p.estado !== 'publicada' && !todas) continue;
    try {
      const buf = p.arquivo.startsWith('repo:')
        ? fs.readFileSync(path.join(process.cwd(), 'content', 'wiki', p.arquivo.slice(5)))
        : Buffer.from(await (await sb.storage.from('wiki').download(p.arquivo)).data.arrayBuffer());
      zip.file(`${p.estado === 'publicada' ? '' : (p.estado === 'oculta' ? 'Ocultas' : 'Rascunhos') + '/'}${p.name.replace(/[\\/:*?"<>|]/g, '-')}.docx`, buf);
    } catch (e) { console.error('zip wiki', p.slug, e); }
  }
  const dados = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const nome = `wikis-${Date.now()}.zip`;
  const { error } = await sb.storage.from('backups').upload(`temp/${nome}`, dados, { contentType: 'application/zip', upsert: true });
  if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
  const { data } = await sb.storage.from('backups').createSignedUrl(`temp/${nome}`, 600, { download: 'Wikis D.K..zip' });
  // apaga zips temporários antigos
  const { data: velhos } = await sb.storage.from('backups').list('temp', { limit: 100 });
  const apagar = (velhos || []).filter((f) => Number(/wikis-(\d+)/.exec(f.name)?.[1]) < Date.now() - 3600e3).map((f) => `temp/${f.name}`);
  if (apagar.length) await sb.storage.from('backups').remove(apagar);
  return NextResponse.redirect(data.signedUrl);
}
