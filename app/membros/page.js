import Link from 'next/link';
import Avatar from '../../components/Avatar';
import { clienteServidor } from '../../lib/supabase/server';
import { CARGOS, tempoDesde } from '../../lib/viewer';

export const metadata = { title: 'Membros' };
const ORDEM = ['narrador', 'editor', 'jogador', 'leitor'];
const GRUPO = { narrador: 'Narrador', editor: 'Editores', jogador: 'Jogadores', leitor: 'Leitores' };

export default async function Membros() {
  const sb = await clienteServidor();
  const { data } = sb ? await sb.from('perfis').select('id, nome, cargo, foto_url, protagonistas, no_rpg_desde').order('nome') : { data: [] };
  const lista = data || [];
  return (
    <div className="wrap">
      <h1 style={{ fontSize: 26, margin: '0 0 16px' }}>Membros</h1>
      {!lista.length && <p className="muted">Ainda não há membros cadastrados.</p>}
      {ORDEM.map((c) => {
        const g = lista.filter((m) => m.cargo === c);
        if (!g.length) return null;
        return (
          <section key={c} style={{ marginBottom: 22 }}>
            <h2 style={{ fontSize: 13, letterSpacing: 1, textTransform: 'uppercase', color: 'var(--mute)' }}>{GRUPO[c]} — {g.length}</h2>
            <div className="grid">
              {g.map((m) => (
                <Link key={m.id} href={`/membros/${m.id}`} className="card row" style={{ flexWrap: 'nowrap' }}>
                  <Avatar perfil={m} />
                  <span style={{ minWidth: 0 }}>
                    <b style={{ display: 'block' }}>{m.nome}</b>
                    <span className="small muted">{c === 'jogador' && m.protagonistas?.length ? `${m.protagonistas.join(', ')} · ${tempoDesde(m.no_rpg_desde)}` : CARGOS[c]}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
