'use client';
import { useId, useMemo, useState } from 'react';

const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Campo para escrever ou escolher (mostra sugestões enquanto digita). Envia o valor certo no formulário.
export default function EscolherDigitando({ name, opcoes, inicial = '', placeholder }) {
  const id = useId();
  const [texto, setTexto] = useState(() => opcoes.find((o) => o.valor === inicial)?.rotulo || '');
  const valor = useMemo(() => {
    const t = norm(texto); if (!t) return '';
    const exata = opcoes.find((o) => norm(o.rotulo) === t || norm(o.busca) === t);
    if (exata) return exata.valor;
    return (opcoes.find((o) => norm(o.rotulo).startsWith(t)) || opcoes.find((o) => norm(o.rotulo).includes(t)))?.valor || '';
  }, [texto, opcoes]);
  return (
    <>
      <input className="input" list={id} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={placeholder} autoComplete="off" style={{ flex: 1 }} />
      <datalist id={id}>{opcoes.map((o) => <option key={o.valor} value={o.rotulo} />)}</datalist>
      <input type="hidden" name={name} value={valor} />
    </>
  );
}
