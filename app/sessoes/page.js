import ListaSessoes from '../../components/ListaSessoes';
import { NovaSessao } from '../../components/AgendaForm';
import { sessoes, paraInput } from '../../lib/agenda';
import { getViewer, ehNarrador } from '../../lib/viewer';

export const metadata = { title: 'Sessões' };

export default async function Sessoes() {
  const [v, proximas, passadas] = await Promise.all([getViewer(), sessoes({ futuras: true }), sessoes({ futuras: false, limite: 8 })]);
  const narrador = ehNarrador(v);
  const amanha = new Date(Date.now() + 86400000); amanha.setUTCHours(23, 0, 0, 0); // 20:00 em Brasília
  return (
    <div className="wrap" style={{ maxWidth: 860 }}>
      <h1 style={{ fontSize: 28, margin: '0 0 6px' }}>Sessões</h1>
      <p className="muted small" style={{ marginTop: 0 }}>Agenda das próximas sessões. Quem tem conta recebe lembretes 1 dia antes, 1 hora antes e quando a sessão começa. As sessões ao vivo chegam na etapa 4.</p>
      {narrador && (
        <section className="card" style={{ marginBottom: 20 }}>
          <h2 style={{ fontSize: 16, marginTop: 0 }}>Marcar sessão</h2>
          <NovaSessao padrao={paraInput(amanha)} />
        </section>
      )}
      <h2 className="dk-h1" style={{ background: '#002b80', borderLeftColor: '#001a4d', marginTop: 0 }}>PRÓXIMAS SESSÕES</h2>
      <ListaSessoes lista={proximas} narrador={narrador} vazio="Nenhuma sessão marcada por enquanto." />
      {passadas.length > 0 && (
        <>
          <h2 className="dk-h1" style={{ background: '#4d4d4d', borderLeftColor: '#262626' }}>SESSÕES ANTERIORES</h2>
          <ListaSessoes lista={passadas} narrador={false} vazio="" />
        </>
      )}
    </div>
  );
}
