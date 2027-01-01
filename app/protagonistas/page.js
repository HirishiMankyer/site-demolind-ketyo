import Link from 'next/link';
import ProtagonistaForm from '../../components/ProtagonistaForm';
import Ficha from '../../components/FichaProtagonista';
import DefinirLocal from '../../components/DefinirLocal';
import { listarProtagonistas, participacoes, agruparPorRpg } from '../../lib/protagonistas';
import { wikiDoViewer } from '../../lib/publico';
import { membrosMapa } from '../../lib/sessoes';

export const metadata = { title: 'Protagonistas' };

export default async function Protagonistas() {
  const [{ w, narrador }, lista, part, membros] = await Promise.all([wikiDoViewer(), listarProtagonistas(), participacoes(), membrosMapa()]);
  const atuais = lista.filter((p) => p.ativo), ex = lista.filter((p) => !p.ativo);
  const jogadores = Object.entries(membros).filter(([, m]) => m.cargo !== 'narrador').map(([id, m]) => ({ id, nome: m.nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const contagem = {};
  for (const p of atuais) if (p.jogador) contagem[p.jogador] = (contagem[p.jogador] || 0) + 1;
  const props = { w, membros, part, narrador, jogadores, contagem };
  return (
    <div className="wrap" style={{ maxWidth: 1000 }}>
      <DefinirLocal texto="vendo os protagonistas" />
      <h1 style={{ fontSize: 28, margin: '0 0 6px' }}>Protagonistas</h1>
      <p className="muted small" style={{ marginTop: 0 }}>Os protagonistas atuais de cada RPG e quem os controla. Cada jogador controla até 3 protagonistas.</p>
      {narrador && (
        <details className="card" style={{ marginBottom: 20 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Cadastrar protagonista</summary>
          <div style={{ marginTop: 12 }}><ProtagonistaForm jogadores={jogadores} contagem={contagem} /></div>
        </details>
      )}
      {!atuais.length && <div className="card small muted">Nenhum protagonista cadastrado ainda.</div>}
      {agruparPorRpg(atuais).map((g) => (
        <section key={g.rpg} style={{ marginBottom: 24 }}>
          <h2 className="dk-faixa" style={{ background: '#1f6f43', borderLeftColor: '#0f3d24' }}>{g.rpg.toUpperCase()}</h2>
          <div className="fichas">{g.lista.map((p) => <Ficha key={p.id} p={p} {...props} />)}</div>
        </section>
      ))}
      {ex.length > 0 && (
        <details style={{ marginTop: 10 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Ex-protagonistas ({ex.length})</summary>
          <div className="fichas" style={{ marginTop: 12 }}>{ex.map((p) => <Ficha key={p.id} p={p} {...props} />)}</div>
        </details>
      )}
    </div>
  );
}
