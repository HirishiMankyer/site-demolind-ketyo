'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import FormAcao from './FormAcao';
import { RPGS_PRINCIPAIS } from '../lib/rpgs';
import { salvarProtagonista, apagarProtagonista } from '../app/acoes/protagonistas';

// Formulário do Narrador: cadastrar ou editar um protagonista.
export default function ProtagonistaForm({ p, jogadores, contagem }) {
  const [aberto, setAberto] = useState(!p);
  const [pend, start] = useTransition();
  const router = useRouter();
  if (p && !aberto) return <button className="btn" onClick={() => setAberto(true)}>Editar</button>;
  const livre = (j) => (contagem[j.id] || 0) < 3 || j.id === p?.jogador;
  return (
    <div style={{ width: '100%', marginTop: p ? 10 : 0 }}>
      <FormAcao acao={salvarProtagonista} botao={p ? 'Salvar' : 'Cadastrar protagonista'} extra={p && (
        <>
          <button type="button" className="btn" onClick={() => setAberto(false)}>Fechar</button>
          <button type="button" className="btn danger" disabled={pend} onClick={() => { if (confirm(`Apagar ${p.nome} do cadastro? Os capítulos antigos continuam com o nome.`)) start(async () => { await apagarProtagonista(p.id); router.refresh(); }); }}>Apagar</button>
        </>
      )}>
        {p && <input type="hidden" name="id" value={p.id} />}
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <label style={{ flex: '1 1 180px' }}>Nome<input className="input" name="nome" defaultValue={p?.nome} maxLength={60} required /></label>
          <label style={{ flex: '0 1 150px' }}>RPG<select name="rpg" defaultValue={RPGS_PRINCIPAIS.includes(p?.rpg) ? p.rpg : 'RPG W.E.'}>{RPGS_PRINCIPAIS.map((r) => <option key={r}>{r}</option>)}</select></label>
          <label style={{ flex: '1 1 200px' }}>Jogador que controla
            <select name="jogador" defaultValue={p?.jogador || ''}>
              <option value="">Ninguém por enquanto</option>
              {jogadores.map((j) => <option key={j.id} value={j.id} disabled={!livre(j)}>{j.nome}{!livre(j) ? ' (já tem 3)' : ''}</option>)}
            </select>
          </label>
        </div>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <label style={{ flex: '0 1 170px' }}>Situação<select name="ativo" defaultValue={p && !p.ativo ? 'nao' : 'sim'}><option value="sim">Protagonista atual</option><option value="nao">Ex-protagonista</option></select></label>
          <label style={{ flex: '0 1 170px' }}>No RPG desde<input className="input" type="date" name="no_rpg_desde" defaultValue={p?.no_rpg_desde || ''} /></label>
          <label style={{ flex: '0 1 200px' }}>Cor nas sessões
            <span className="row" style={{ gap: 8 }}>
              <input type="color" name="cor" defaultValue={p?.cor || '#16a34a'} style={{ width: 44, height: 34, padding: 2 }} />
              <span className="check small"><input type="checkbox" name="cor_usar" defaultChecked={!!p?.cor} /> usar esta cor</span>
            </span>
          </label>
          <label style={{ flex: '1 1 200px' }}>Página da ficha (se o nome for diferente)<input className="input" name="wiki" defaultValue={p?.wiki || ''} placeholder="Vazio = a wiki com o mesmo nome" /></label>
        </div>
        <label>Introdução própria (opcional)<textarea name="introducao" defaultValue={p?.introducao || ''} maxLength={1500} style={{ minHeight: 70 }} placeholder="Vazio = usa a seção Introdução da wiki do personagem" /></label>
      </FormAcao>
    </div>
  );
}
