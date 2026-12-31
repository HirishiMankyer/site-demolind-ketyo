import 'server-only';

// Tira todos os fatores (2FA) de uma conta, pelo servidor. Usado pelo D.K Guard e pelo Narrador.
export async function tirarFatores(admin, userId) {
  const { data } = await admin.auth.admin.mfa.listFactors({ userId });
  let n = 0;
  for (const f of data?.factors || []) { const { error } = await admin.auth.admin.mfa.deleteFactor({ userId, id: f.id }); if (!error) n++; }
  return n;
}
