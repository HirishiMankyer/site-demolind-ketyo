'use client';
import { textoRetorno } from '../lib/retorno';
import Link from 'next/link';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { clienteNavegador } from '../lib/supabase/browser';
import { rotuloRpg } from '../lib/rpgs';

const ha = (d) => { const m = Math.round((Date.now() - new Date(d)) / 60000); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : `há ${Math.floor(m / 60)} h`; };

// Faixa "Ao vivo agora" da página inicial; atualiza sozinha quando um capítulo abre, pausa ou encerra.
export default function AoVivoAgora({ lista }) {
  const router = useRouter();
  useEffect(() => {
    const sb = clienteNavegador(); if (!sb) return;
    const canal = sb.channel('home-ao-vivo').on('postgres_changes', { event: '*', schema: 'public', table: 'capitulos' }, () => router.refresh()).subscribe();
    const t = setInterval(() => router.refresh(), 60000);
    return () => { sb.removeChannel(canal); clearInterval(t); };
  }, [router]);
  if (!lista.length) return null;
  return (
    <section className="ao-vivo-home" aria-label="Sessões ao vivo agora">
      <div className="ao-vivo-tit"><span className="pulso" aria-hidden="true" /> AO VIVO AGORA</div>
      <div className="ao-vivo-lista">
        {lista.map((c) => (
          <Link key={c.id} href={`/sessoes/${c.id}`} className="ao-vivo-card">
            <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
              <b>{rotuloRpg(c)} · Capítulo {c.numero}{c.titulo ? ` · ${c.titulo}` : ''}</b>
              <span className={`tag ${c.estado === 'pausado' ? 'oculta' : 'cargo'}`} style={{ marginLeft: 0 }}>{c.estado === 'pausado' ? 'pausado' : c.turno === 'narrador' ? 'vez do Narrador' : 'vez dos jogadores'}</span>
            </div>
            {c.estado === 'pausado' && <div className="small" style={{ color: 'var(--accent)' }}>⏸ {textoRetorno(c)}</div>}
            <div className="small muted">Protagonistas: {(c.protagonistas || []).map((p) => p.nome).join(', ')}</div>
            {c.ultima && <div className="small ultima">{c.ultima.tipo === 'an' ? 'Narrador' : c.ultima.personagem}: {c.ultima.texto.replace(/[*_]+/g, '').slice(0, 140)}{c.ultima.texto.length > 140 ? '…' : ''} <span className="muted">· {ha(c.ultima.criada_em)}</span></div>}
            <span className="small" style={{ color: 'var(--accent)', fontWeight: 600 }}>Assistir ›</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
