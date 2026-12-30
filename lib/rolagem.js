'use client';
// Rolagem dos chats (todos): lembrar onde parou, saber até onde a pessoa viu e botão "ir para o fim".
// Cada mensagem da lista precisa do atributo data-mid="ID".

// Maior ID de mensagem que aparece (pelo menos o começo) na área visível da lista
export function ultimoVisivel(caixa) {
  if (!caixa) return 0;
  const r = caixa.getBoundingClientRect();
  if (!r.height) return 0;
  let max = 0;
  for (const el of caixa.querySelectorAll('[data-mid]')) {
    const t = el.getBoundingClientRect().top;
    if (t < r.bottom - 8) { const id = Number(el.dataset.mid); if (id > max) max = id; } else break;
  }
  return max;
}

export const pertoDoFim = (caixa, folga = 120) => !caixa || caixa.scrollHeight - caixa.scrollTop - caixa.clientHeight < folga;

const CHAVE = (k) => 'dk-rolagem:' + k;
// Guarda a mensagem do topo da tela (e quanto dela já passou), ou "no fim"
export function salvarPosicao(chave, caixa) {
  if (!chave || !caixa) return;
  try {
    if (pertoDoFim(caixa, 40)) { localStorage.setItem(CHAVE(chave), JSON.stringify({ fim: true })); return; }
    const r = caixa.getBoundingClientRect();
    for (const el of caixa.querySelectorAll('[data-mid]')) {
      const e = el.getBoundingClientRect();
      if (e.bottom > r.top + 4) { localStorage.setItem(CHAVE(chave), JSON.stringify({ id: Number(el.dataset.mid), off: Math.round(e.top - r.top) })); return; }
    }
  } catch {}
}
// Volta para onde estava. Devolve true se ficou no meio (não no fim).
export function restaurarPosicao(chave, caixa) {
  if (!chave || !caixa) return false;
  let p = null; try { p = JSON.parse(localStorage.getItem(CHAVE(chave)) || 'null'); } catch {}
  if (!p || p.fim || !p.id) { caixa.scrollTop = caixa.scrollHeight; return false; }
  const el = caixa.querySelector(`[data-mid="${p.id}"]`);
  if (!el) { caixa.scrollTop = caixa.scrollHeight; return false; }
  caixa.scrollTop += el.getBoundingClientRect().top - caixa.getBoundingClientRect().top - (p.off || 0);
  return !pertoDoFim(caixa, 40);
}
