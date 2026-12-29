import EnviarCapitulo from '../../components/biblioteca/EnviarCapitulo';
import ListaBiblioteca from '../../components/biblioteca/ListaBiblioteca';
import { capitulosEncerrados } from '../../lib/biblioteca';
import { proximosNumeros } from '../../lib/sessoes';
import { nomesProtagonistas } from '../../lib/protagonistas';
import { getViewer, ehNarrador } from '../../lib/viewer';
import BuscaTextos from '../../components/BuscaTextos';

export const metadata = { title: 'Biblioteca' };

export default async function Biblioteca() {
  const [v, grupos] = await Promise.all([getViewer(), capitulosEncerrados()]);
  const narrador = ehNarrador(v);
  return (
    <div className="wrap" style={{ maxWidth: 900 }}>
      <h1 style={{ fontSize: 28, margin: '0 0 6px' }}>Biblioteca</h1>
      <p className="muted small" style={{ marginTop: 0 }}>Todos os capítulos encerrados de cada RPG, em ordem. Os capítulos abrem no modo livro. Enquanto a versão revisada não chega, o capítulo mostra o registro completo da sessão.</p>
      {narrador && (
        <details className="card" style={{ marginBottom: 20 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Publicar capítulo só de narração</summary>
          <div style={{ marginTop: 12 }}><EnviarCapitulo modo="narracao" proximos={await proximosNumeros()} protagonistas={await nomesProtagonistas()} /></div>
        </details>
      )}
      {grupos.length > 0 && <div style={{ marginBottom: 20 }}><BuscaTextos modo="biblioteca" /></div>}
      {!grupos.length && <div className="card small muted">Nenhum capítulo encerrado ainda.</div>}
      {grupos.length > 0 && <ListaBiblioteca grupos={grupos} />}
    </div>
  );
}
