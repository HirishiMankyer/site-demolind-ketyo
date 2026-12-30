import Link from 'next/link';
import { clienteServidor } from '../../../lib/supabase/server';
import { getViewer, ehNarrador } from '../../../lib/viewer';
import { Emergencia, Convites, Bloqueios } from '../../../components/PainelSeguranca';

export const metadata = { title: 'Segurança · Equipe' };

const LISTA = [
  ['Verificação em duas etapas (2FA) no GitHub', 'github.com › foto › Settings › Password and authentication › Two-factor authentication.'],
  ['2FA no Vercel', 'vercel.com › foto › Account Settings › Authentication › Two-Factor Authentication.'],
  ['2FA no Supabase', 'supabase.com › foto › Account preferences › Security › Multi-factor authentication.'],
  ['2FA no Google (o Gmail do site e o seu)', 'myaccount.google.com › Segurança › Verificação em duas etapas.'],
  ['Supabase: recusar senhas vazadas', 'Authentication › Sign In / Providers › Email › "Prevent use of leaked passwords" (ligado).'],
  ['Supabase: confirmar o e-mail no cadastro', 'Authentication › Sign In / Providers › Email › "Confirm email" (ligado).'],
  ['Supabase: Security Advisor', 'Advisors › Security Advisor › rodar e me mandar o que aparecer em vermelho.'],
  ['Limites de gasto', 'Vercel › Settings › Billing › Spend Management; Supabase › Organization › Billing › Spend cap (ligado).'],
  ['Anti-robô (opcional)', 'Cloudflare Turnstile: crie o site, ponha a Site Key no Vercel (NEXT_PUBLIC_TURNSTILE_SITE_KEY) e a Secret Key no Supabase (Authentication › Attack Protection › CAPTCHA).']
];

export default async function Seguranca() {
  const v = await getViewer();
  const sb = await clienteServidor();
  const narrador = ehNarrador(v);
  const [{ data: cfg, error }, { data: convites }, { data: bloqueios }, { data: perfis }] = await Promise.all([
    sb.from('seguranca').select('*').eq('id', 1).maybeSingle(),
    sb.from('convites').select('*').order('criado_em', { ascending: false }).limit(100),
    narrador ? sb.from('emails_bloqueados').select('*').order('em', { ascending: false }) : { data: [] },
    sb.from('perfis').select('id, nome')
  ]);
  if (error || !cfg) return <div className="card"><p className="msg erro" style={{ margin: 0 }}>Falta rodar o <b>seguranca.sql</b> no Supabase.</p></div>;
  const nomes = Object.fromEntries((perfis || []).map((p) => [p.id, p.nome]));
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {narrador && <Emergencia cfg={cfg} />}
      <Convites lista={convites || []} nomes={nomes} />
      {narrador && <Bloqueios lista={bloqueios || []} />}
      {narrador && (
        <section className="card seg-card">
          <h2>✅ O que só você pode fazer fora do site</h2>
          <ol className="seg-check">{LISTA.map(([t, d]) => <li key={t}><b>{t}</b><br /><span className="small muted">{d}</span></li>)}</ol>
          <h3>Se você perder o acesso à conta de Narrador</h3>
          <p className="small">Pelo site ninguém consegue mexer no cargo de Narrador. Se esquecer a senha, use <b>Esqueci a senha</b> (o link vai para o seu e-mail). Se alguém pegar a sua conta, entre no Supabase e rode o <b>emergencia-narrador.sql</b> (ele tira a pessoa de todos os aparelhos e troca o e-mail da conta). Por isso o 2FA do Supabase e do Gmail é o mais importante da lista.</p>
          <p className="small muted" style={{ margin: 0 }}>Veja também o <Link className="wl" href="/equipe/registro">Registro da equipe</Link> e as <Link className="wl" href="/equipe/copias">Cópias de segurança</Link>.</p>
        </section>
      )}
    </div>
  );
}
