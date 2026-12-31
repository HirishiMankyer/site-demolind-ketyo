import 'server-only';
import { clienteAdmin } from './supabase/server';
import { enviarPendentes } from './push';

// Alerta de segurança da conta: sempre chega (no sino e no aparelho), não dá para desligar.
// Serve para a pessoa perceber logo se outra pessoa mexeu na conta dela.
export async function alertarSeguranca(perfil, titulo, texto) {
  try {
    const admin = clienteAdmin();
    if (!admin || !perfil) return;
    const { error } = await admin.from('notificacoes').insert({
      perfil, tipo: 'seguranca', titulo: String(titulo).slice(0, 200),
      texto: String(texto || '') + ' Se não foi você, use "Sair de todos os aparelhos" na Conta e avise o Narrador.', link: '/conta'
    });
    if (error) { console.error('alerta de segurança:', error.message); return; }
    await enviarPendentes();
  } catch (e) { console.error('alerta de segurança:', e.message); }
}
