// Balão de contagem: até 999, depois "+999"
export const fmtContagem = (n) => (n > 999 ? '+999' : String(n));
