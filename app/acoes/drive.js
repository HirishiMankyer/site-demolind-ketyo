'use server';
import { revalidatePath } from 'next/cache';
import { getViewer, ehEquipe } from '../../lib/viewer';
import { sincronizarDrive } from '../../lib/drive';

export async function sincronizarAgora() {
  const v = await getViewer();
  if (!ehEquipe(v)) return { erro: 'Apenas a equipe.' };
  try {
    const r = await sincronizarDrive();
    revalidatePath('/equipe/drive');
    if (!r.configurado) return { erro: 'O Drive ainda não está configurado no Vercel.' };
    const partes = [r.importados.length && `${r.importados.length} atualizada(s): ${r.importados.join(', ')}`, r.novos.length && `${r.novos.length} nova(s) como rascunho: ${r.novos.join(', ')}`, r.pendentes && `${r.pendentes} na fila para a próxima rodada`].filter(Boolean);
    return r.erros.length ? { erro: `Com erro: ${r.erros.join(' · ')}` } : { ok: partes.length ? partes.join(' · ') : `Tudo em dia (${r.total} arquivos na pasta).` };
  } catch (e) { return { erro: e.message }; }
}
