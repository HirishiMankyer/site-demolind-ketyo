'use server';
import { revalidatePath } from 'next/cache';
import { getViewer, ehNarrador } from '../../lib/viewer';
import { fazerBackup, conferirBackup } from '../../lib/backup';

export async function copiaAgora() {
  const v = await getViewer();
  if (!ehNarrador(v)) return { erro: 'Só o Narrador.' };
  try { const r = await fazerBackup(); revalidatePath('/equipe/copias'); return { ok: `Cópia feita e conferida: ${r.nome}` }; }
  catch (e) { return { erro: e.message }; }
}

export async function conferirCopia(nome) {
  const v = await getViewer();
  if (!ehNarrador(v)) return { erro: 'Só o Narrador.' };
  try { return { ok: await conferirBackup(nome) }; } catch (e) { return { erro: e.message }; }
}
