'use server';
import { revalidatePath } from 'next/cache';
import { getViewer, ehNarrador } from '../../lib/viewer';
import { fazerBackup } from '../../lib/backup';

export async function copiaAgora() {
  const v = await getViewer();
  if (!ehNarrador(v)) return { erro: 'Só o Narrador.' };
  try { const r = await fazerBackup(); revalidatePath('/equipe/copias'); return { ok: `Cópia feita: ${r.nome}` }; }
  catch (e) { return { erro: e.message }; }
}
