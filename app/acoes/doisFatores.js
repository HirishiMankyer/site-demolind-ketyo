'use server';
import { revalidatePath } from 'next/cache';
import { clienteAdmin } from '../../lib/supabase/server';
import { getViewer, ehNarrador } from '../../lib/viewer';
import { alertarSeguranca } from '../../lib/alertas';
import { tirarFatores } from '../../lib/doisFatores';

// Alerta de segurança quando a própria pessoa liga ou desliga o 2FA
export async function avisarDoisFatores(o) {
  const v = await getViewer();
  if (!v) return;
  if (o === 'ligou') await alertarSeguranca(v.id, '🔐 A verificação em duas etapas foi ativada na sua conta', 'A partir de agora, entrar pede o código do app autenticador.');
  if (o === 'desligou') await alertarSeguranca(v.id, '🔓 A verificação em duas etapas foi desligada na sua conta', 'A conta voltou a entrar só com a senha.');
  revalidatePath('/conta');
}

// O Narrador desliga o 2FA de um membro que perdeu o celular
export async function tirarDoisFatoresMembro(id) {
  const v = await getViewer();
  if (!ehNarrador(v)) return { erro: 'Só o Narrador faz isso.' };
  if (id === v.id) return { erro: 'Para a sua própria conta, use um código D.K Guard.' };
  const admin = clienteAdmin();
  if (!admin) return { erro: 'Falta a chave secreta do Supabase na Vercel.' };
  const n = await tirarFatores(admin, id);
  await alertarSeguranca(id, '🔓 O Narrador desligou a verificação em duas etapas da sua conta', 'Entre com a senha e ative de novo na Conta.');
  revalidatePath('/equipe/membros');
  return { ok: n ? 'Verificação em duas etapas desligada. A pessoa entra com a senha e ativa de novo.' : 'Esta conta não tinha verificação em duas etapas.' };
}
