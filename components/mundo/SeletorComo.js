'use client';
import { useTransition, useState } from 'react';
import { useRouter } from 'next/navigation';
import { andarComo } from '../../app/acoes/mundo';

// Com quem a pessoa anda no Mundo: como visitante (leitor) ou como um protagonista dela.
// Os NPCs reagem a quem chega, e o progresso e o Diário ficam separados por personagem.
export default function SeletorComo({ como, equipe }) {
  const router = useRouter();
  const [pend, iniciar] = useTransition();
  const [erro, setErro] = useState(null);
  if (!como.opcoes.length) return null;
  const meus = como.opcoes.filter((p) => p.meu);
  const outros = como.opcoes.filter((p) => !p.meu);
  const trocar = (id) => iniciar(async () => { setErro(null); const r = await andarComo(id); if (r?.erro) setErro(r.erro); else router.refresh(); });
  const atual = como.opcoes.find((p) => p.id === como.como);
  return (
    <div className={`mundo-como ${como.como ? 'ligado' : ''}`}>
      <label htmlFor="mundo-como">🚶 Andando como</label>
      <select id="mundo-como" className="input" value={como.como} disabled={pend} onChange={(e) => trocar(e.target.value)}>
        <option value={0}>Visitante (leitor)</option>
        {meus.length > 0 && <optgroup label="Seus protagonistas">{meus.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</optgroup>}
        {equipe && outros.length > 0 && <optgroup label="Outros protagonistas (teste da Equipe)">{outros.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</optgroup>}
      </select>
      {atual && !atual.meu && <span className="chip aviso">teste</span>}
      {erro && <span className="msg erro">{erro}</span>}
    </div>
  );
}
