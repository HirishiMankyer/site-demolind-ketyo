import { EditarSessao } from './AgendaForm';
import { diaCurto, semana, hora, paraInput } from '../lib/agenda';
import { rotuloRpg } from '../lib/rpgs';

export default function ListaSessoes({ lista, narrador, vazio }) {
  if (!lista.length) return <div className="card small muted">{vazio}</div>;
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {lista.map((s) => {
        const agora = new Date(s.inicio) <= new Date();
        return (
          <div key={s.id} className="card sessao" style={{ flexWrap: 'wrap' }}>
            <div className="dia">{diaCurto(s.inicio)}<small>{hora(s.inicio)}</small></div>
            <div style={{ flex: 1, minWidth: 180 }}>
              <div style={{ fontWeight: 600 }}>{s.titulo} {agora && <span className="tag cargo">acontecendo</span>}</div>
              <div className="small muted">{rotuloRpg(s)} · {semana(s.inicio)}</div>
              {s.descricao && <div className="small" style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>{s.descricao}</div>}
            </div>
            {narrador && <EditarSessao s={{ ...s, quando: paraInput(s.inicio) }} />}
          </div>
        );
      })}
    </div>
  );
}
