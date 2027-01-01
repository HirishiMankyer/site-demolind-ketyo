import Link from 'next/link';
import NovidadesWiki from '../components/NovidadesWiki';
import { loadWiki, pageFolders, rotuloPastas } from '../lib/wiki';
import { ultimaAtualizacao } from '../lib/datas';
import WikiSearch from '../components/WikiSearch';
import { getViewer } from '../lib/viewer';
import { supabaseLigado } from '../lib/supabase/env';
import { sessoes, diaCurto, hora } from '../lib/agenda';
import { minhasLeituras, estadoLeitura, progressoDe } from '../lib/leituras';
import { ultimosNaBiblioteca } from '../lib/biblioteca';
import { rotuloRpg } from '../lib/rpgs';
import { FaixaApp } from '../components/InstalarApp';
import AoVivoAgora from '../components/AoVivoAgora';
import SituacaoCapitulo from '../components/biblioteca/SituacaoCapitulo';
import { sessoesAoVivo } from '../lib/aovivo';

export default async function Home() {
  const [w, v, prox, leituras, novos, aoVivo] = await Promise.all([loadWiki('publico'), getViewer(), sessoes({ futuras: true, limite: 3 }), minhasLeituras(), ultimosNaBiblioteca(4), sessoesAoVivo()]);
  const continuar = leituras ? Object.values(leituras).filter((l) => w.bySlug[l.slug] && estadoLeitura(l, w.bySlug[l.slug]) !== 'inteira').sort((a, b) => new Date(b.atualizado_em) - new Date(a.atualizado_em)).slice(0, 4) : [];
  const lidasInteiras = leituras ? w.pages.filter((p) => estadoLeitura(leituras[p.slug], p) === 'inteira').length : 0;
  const recentes = w.pages.map((p) => ({ ...p, quando: ultimaAtualizacao(p) })).sort((a, b) => b.quando.valor - a.quando.valor).slice(0, 8);
  const pages = w.pages.map((p) => ({ name: p.name, slug: p.slug, summary: p.summary, folder: rotuloPastas(p, w.conf) }));
  const sec = (title, a, b) => <h2 className="dk-faixa" style={{ background: a, borderLeftColor: b, marginTop: 0 }}>{title}</h2>;

  return (
    <div className="wrap">
      <FaixaApp />
      <AoVivoAgora lista={aoVivo} />
      <section style={{ borderRadius: 16, padding: '26px 28px', background: 'var(--hero)', color: '#fff', marginBottom: 24 }}>
        <div style={{ fontSize: 12, letterSpacing: 2, opacity: 0.85 }}>LIGHT NOVEL / RPG</div>
        <h1 style={{ margin: '6px 0 8px', fontSize: 34 }}>Demolind Ketyo</h1>
        <p style={{ margin: 0, maxWidth: 640, lineHeight: 1.6, opacity: 0.92 }}>A enciclopédia do universo de Demolind Ketyo. Wiki, sessões ao vivo, a Biblioteca com todos os capítulos, notícias e extras.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
          <Link href="/wiki" style={{ padding: '11px 18px', borderRadius: 10, background: '#fff', color: '#26215c', fontWeight: 600 }}>Wiki</Link>
          {[['/biblioteca', 'Biblioteca'], ['/noticias', 'Notícias'], ['/extras', 'Extras'], ['/regras', '📜 Regras']].map(([h, t]) => (
            <Link key={h} href={h} style={{ padding: '11px 18px', borderRadius: 10, border: '1px solid rgba(255,255,255,.5)', fontWeight: 600 }}>{t}</Link>
          ))}
        </div>
      </section>

      <div className="layout">
        <main className="main">
          <div style={{ marginBottom: 24 }}><WikiSearch pages={pages} /></div>
          {sec('WIKIS ATUALIZADAS', '#669900', '#334d00')}
          <div className="list" style={{ marginBottom: 24 }}>
            {recentes.map((p) => (
              <Link key={p.slug} href={`/wiki/${p.slug}`}><span style={{ color: 'var(--accent)' }}>{p.name}{p.quando.tipo === 'atualizada' && <NovidadesWiki slug={p.slug} nome={p.name} notas={p.notas} quando={p.quando.texto} compacto />}</span><span className="small muted">{p.quando.texto ? `${p.quando.tipo} ${p.quando.texto}` : ''}</span></Link>
            ))}
          </div>
          {novos.length > 0 && <>
            {sec('NOVOS NA BIBLIOTECA', '#3c3489', '#26215c')}
            <div className="list" style={{ marginBottom: 24 }}>
              {novos.map((c) => <Link key={c.id} href={`/biblioteca/${c.id}`}><span><b>{rotuloRpg(c)} · Capítulo {c.numero}</b>{c.titulo ? ` · ${c.titulo}` : ''}</span><SituacaoCapitulo c={c} /></Link>)}
            </div>
          </>}
          {sec('PRÓXIMAS SESSÕES', '#002b80', '#001a4d')}
          {prox.length ? (
            <div className="list" style={{ marginBottom: 24 }}>
              {prox.map((s) => <Link key={s.id} href="/sessoes"><span><b>{s.titulo}</b> <span className="muted small">· {s.rpg}</span></span><span className="small muted">{diaCurto(s.inicio)} às {hora(s.inicio)}</span></Link>)}
            </div>
          ) : <div className="card small muted" style={{ marginBottom: 24 }}>Nenhuma sessão marcada por enquanto.</div>}
        </main>
        <aside style={{ flex: '1 1 260px', maxWidth: 340, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card">
            <div style={{ fontWeight: 600, marginBottom: 8 }}>Na wiki</div>
            <div className="small muted" style={{ lineHeight: 1.8 }}>
              {w.conf.pastas.map((f) => {
                const n = w.pages.filter((p) => pageFolders(p, w.conf).some((x) => x.split('/')[0] === f)).length;
                return <div key={f} style={{ display: 'flex', justifyContent: 'space-between' }}><span>{f}</span><span>{n || '—'}</span></div>;
              })}
            </div>
          </div>
          {supabaseLigado && (v ? (
            <div className="card small" style={{ lineHeight: 1.6 }}>Olá, <b>{v.perfil.nome}</b>! <Link className="wl" href="/conta">Sua conta</Link> · <Link className="wl" href="/membros">Membros</Link><div style={{ marginTop: 8 }}>Você leu <b>{lidasInteiras}</b> de {w.pages.length} wikis por inteiro.</div>
              {continuar.length > 0 && <div style={{ marginTop: 8 }}><div className="muted">Continuar lendo</div>{continuar.map((l) => <div key={l.slug}><Link className="wl" href={`/wiki/${l.slug}`}>{w.bySlug[l.slug].name}</Link> <span className="muted">· {estadoLeitura(l, w.bySlug[l.slug]) === 'atualizada' ? 'atualizada' : progressoDe(l) + '%'}</span></div>)}</div>}
            </div>
          ) : (
            <div className="card small" style={{ lineHeight: 1.6 }}><b>Faça parte</b><div className="muted" style={{ margin: '4px 0 10px' }}>Crie uma conta para ter perfil, acompanhar sua leitura das wikis e receber avisos de sessões e páginas novas.</div><div className="row"><Link className="btn primary" href="/cadastrar">Criar conta</Link><Link className="btn" href="/entrar">Entrar</Link></div></div>
          ))}
        </aside>
      </div>
    </div>
  );
}
