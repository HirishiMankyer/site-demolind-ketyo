import Link from 'next/link';
import { EditarSessao } from './AgendaForm';
import SeguirSessao from './SeguirSessao';
import { diaCurto, semana, hora, paraInput } from '../lib/agenda';
import { rotuloRpg } from '../lib/rpgs';

export default function ListaSessoes({ lista, narrador, vazio, proximos, jogadores, capitulos = {}, seguidas = null }) {
  if (!lista.length) return <div className="card small muted">{vazio}</div>;
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {lista.map((s) => {
        const agora = new Date(s.inicio) <= new Date();
        const cap = s.capitulo && capitulos[s.capitulo];
        return (
          <div key={s.id} className="card sessao" style={{ flexWrap: 'wrap' }}>
            <div className="dia">{diaCurto(s.inicio)}<small>{hora(s.inicio)}</small></div>
            <div style={{ flex: 1, minWidth: 180 }}>
              <div style={{ fontWeight: 600 }}>{s.titulo} {agora && <span className="tag cargo">acontecendo</span>}</div>
              <div className="small muted">{rotuloRpg(s)} · {semana(s.inicio)}</div>
              {s.protagonistas?.length > 0 && <div className="small" style={{ marginTop: 4 }}>Protagonistas: {s.protagonistas.map((p) => p.nome).join(', ')}</div>}
              {s.descricao && <div className="small" style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>{s.descricao}</div>}
            </div>
            {proximos && (cap
              ? <Link className="btn primary" href={cap.tipo === 'narracao' || cap.estado === 'encerrado' ? `/biblioteca/${cap.id}` : `/sessoes/${cap.id}`}>{cap.estado === 'encerrado' ? 'Ler capítulo' : 'Entrar na sessão'}</Link>
              : narrador
                ? <Link className="btn primary" href={`/sessoes/novo?agenda=${s.id}`}>Começar narração</Link>
                : agora && <span className="small muted">Aguardando o Narrador abrir o capítulo…</span>)}
            {seguidas && !(s.protagonistas || []).some((p) => p.perfil === seguidas.eu) && <SeguirSessao agenda={s.id} inicial={seguidas.ids.includes(s.id)} compacto />}
            {narrador && proximos && <EditarSessao proximos={proximos} jogadores={jogadores} s={{ ...s, quando: paraInput(s.inicio) }} />}
          </div>
        );
      })}
    </div>
  );
}
