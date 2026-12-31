// Situação de uma conta a partir da linha de "contas" (sem linha = ativa; suspensão vencida = ativa)
export const situacaoDe = (k) => (!k || k.situacao === 'ativo' || (k.situacao === 'suspenso' && k.ate && new Date(k.ate) <= new Date()) ? 'ativo' : k.situacao);
