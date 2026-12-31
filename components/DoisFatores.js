'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clienteNavegador } from '../lib/supabase/browser';
import { sair } from '../app/acoes/auth';
import { avisarDoisFatores } from '../app/acoes/doisFatores';

// Verificação em duas etapas (2FA) com app autenticador (Google Authenticator, Microsoft Authenticator, Authy, 2FAS…)
const so6 = (t) => t.replace(/\D/g, '').slice(0, 6);
const erroPt = (m = '') => (/invalid totp|invalid code|code/i.test(m) ? 'Código errado ou vencido. Confira o app e digite o código que está aparecendo agora.'
  : /mfa.*(disabled|not enabled)|not enabled/i.test(m) ? 'A verificação em duas etapas está desligada no Supabase (Authentication › Multi-Factor).' : m);

function CampoCodigo({ valor, mudar, enviar, ocupado }) {
  return (
    <div className="row" style={{ gap: 8 }}>
      <input className="input codigo-2fa" inputMode="numeric" autoComplete="one-time-code" placeholder="000000" value={valor} autoFocus
        onChange={(e) => mudar(so6(e.target.value))} onKeyDown={(e) => e.key === 'Enter' && valor.length === 6 && enviar()} aria-label="Código de 6 números" />
      <button className="btn primary" disabled={valor.length !== 6 || ocupado} onClick={enviar}>{ocupado ? 'Conferindo…' : 'Confirmar'}</button>
    </div>
  );
}

// Ativar: mostra o QR code, a pessoa escaneia e digita o primeiro código
export function AtivarDoisFatores({ obrigatorio = false, aoTerminar }) {
  const [passo, setPasso] = useState(obrigatorio ? 'qr' : 'inicio');
  const [fator, setFator] = useState(null);
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState('');
  const [falhou, setFalhou] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const router = useRouter();

  const comecar = async () => {
    setErro(''); setOcupado(true);
    const sb = clienteNavegador();
    // tira tentativas antigas que ficaram pela metade
    const { data: lista } = await sb.auth.mfa.listFactors();
    for (const f of lista?.all || []) if (f.status !== 'verified') await sb.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: `App autenticador ${new Date().toLocaleDateString('pt-BR')}` });
    setOcupado(false);
    if (error) { setErro(erroPt(error.message)); setFalhou(true); return; }
    setFator(data); setPasso('qr');
  };
  useEffect(() => { if (obrigatorio) comecar(); }, []); // eslint-disable-line

  const confirmar = async () => {
    setErro(''); setOcupado(true);
    const { error } = await clienteNavegador().auth.mfa.challengeAndVerify({ factorId: fator.id, code: codigo });
    setOcupado(false);
    if (error) { setErro(erroPt(error.message)); setCodigo(''); return; }
    await avisarDoisFatores('ligou');
    setPasso('pronto'); router.refresh(); aoTerminar?.();
  };

  if (passo === 'inicio') return <button className="btn primary" onClick={comecar} disabled={ocupado}>{ocupado ? 'Preparando…' : '🔐 Ativar a verificação em duas etapas'}</button>;
  if (passo === 'pronto') return <div className="msg ok">✅ Verificação em duas etapas ativada. Daqui para frente, ao entrar, o site pede o código do app. Guarde bem os seus códigos D.K Guard: eles servem se você perder o celular.</div>;
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <ol className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.6 }}>
        <li>Instale um app autenticador no celular (Google Authenticator, Microsoft Authenticator, Authy ou 2FAS).</li>
        <li>No app, toque em <b>adicionar</b> e escaneie o QR code abaixo. No celular, copie a chave e cole no app.</li>
        <li>Digite o código de 6 números que aparecer no app.</li>
      </ol>
      {fator ? (
        <div className="row" style={{ gap: 14, alignItems: 'center' }}>
          {/* QR code em SVG gerado pelo Supabase */}
          <img src={fator.totp.qr_code} alt="QR code para o app autenticador" width={168} height={168} style={{ background: '#fff', borderRadius: 8, padding: 6 }} />
          <div className="small" style={{ minWidth: 0 }}>
            Chave para digitar no app:
            <div className="chave-2fa">{fator.totp.secret}</div>
            <button className="btn small" onClick={() => navigator.clipboard?.writeText(fator.totp.secret)}>Copiar a chave</button>
          </div>
        </div>
      ) : !erro && <p className="small muted">Preparando o QR code…</p>}
      {fator && <CampoCodigo valor={codigo} mudar={setCodigo} enviar={confirmar} ocupado={ocupado} />}
      {erro && <div className="msg erro">{erro}</div>}
      {falhou && obrigatorio && <button className="btn" onClick={comecar}>Tentar de novo</button>}
    </div>
  );
}

// Tela que aparece quando a conta tem 2FA e o código ainda não foi digitado nesta sessão
export function PedirCodigo({ nome }) {
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const router = useRouter();
  const enviar = async () => {
    setErro(''); setOcupado(true);
    const sb = clienteNavegador();
    const { data } = await sb.auth.mfa.listFactors();
    const f = (data?.totp || []).find((x) => x.status === 'verified');
    if (!f) { setOcupado(false); router.refresh(); return; }
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: f.id, code: codigo });
    setOcupado(false);
    if (error) { setErro(erroPt(error.message)); setCodigo(''); return; }
    router.refresh();
  };
  return (
    <div className="wrap" style={{ maxWidth: 480 }}>
      <div className="card" style={{ display: 'grid', gap: 12 }}>
        <h1 style={{ fontSize: 20, margin: 0 }}>🔐 Verificação em duas etapas</h1>
        <p className="small" style={{ margin: 0 }}>{nome ? `${nome}, d` : 'D'}igite o código de 6 números que aparece no seu app autenticador.</p>
        <CampoCodigo valor={codigo} mudar={setCodigo} enviar={enviar} ocupado={ocupado} />
        {erro && <div className="msg erro">{erro}</div>}
        <p className="small muted" style={{ margin: 0 }}>Perdeu o celular? Saia e use um código D.K Guard em "Esqueci a senha": ele cria uma senha nova e desliga o 2FA, para você ativar de novo. Se não tiver códigos, fale com o Narrador.</p>
        <form action={sair}><button className="btn">Sair</button></form>
      </div>
    </div>
  );
}

// Tela obrigatória para a equipe que ainda não ativou
export function ExigirDoisFatores({ nome, cargo }) {
  return (
    <div className="wrap" style={{ maxWidth: 640 }}>
      <div className="card" style={{ display: 'grid', gap: 12 }}>
        <h1 style={{ fontSize: 20, margin: 0 }}>🔐 Ative a verificação em duas etapas</h1>
        <p className="small" style={{ margin: 0 }}>{nome}, contas de {cargo === 'narrador' ? 'Narrador' : 'Editor'} mexem em tudo no site, então precisam da verificação em duas etapas. Assim, mesmo que alguém descubra a sua senha, não entra sem o código do seu celular. Leva um minuto.</p>
        <AtivarDoisFatores obrigatorio />
        <form action={sair}><button className="btn">Sair</button></form>
      </div>
    </div>
  );
}

// Na Conta: ligado/desligado e o botão de desligar (a equipe não pode desligar)
export function DoisFatoresConta({ ativo, equipe }) {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const router = useRouter();
  const desligar = async () => {
    if (!confirm('Desligar a verificação em duas etapas? A conta passa a entrar só com a senha.')) return;
    setOcupado(true); setErro('');
    const sb = clienteNavegador();
    const { data } = await sb.auth.mfa.listFactors();
    for (const f of data?.all || []) { const { error } = await sb.auth.mfa.unenroll({ factorId: f.id }); if (error) { setErro(erroPt(error.message)); break; } }
    await sb.auth.refreshSession();
    await avisarDoisFatores('desligou');
    setOcupado(false); router.refresh();
  };
  if (!ativo) return <AtivarDoisFatores />;
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div className="msg ok" style={{ margin: 0 }}>✅ Ligada. Ao entrar num aparelho, o site pede o código do app.</div>
      {equipe ? <p className="small muted" style={{ margin: 0 }}>Para a equipe, ela é obrigatória e não pode ser desligada.</p>
        : <div><button className="btn" disabled={ocupado} onClick={desligar}>{ocupado ? 'Desligando…' : 'Desligar'}</button></div>}
      {erro && <div className="msg erro">{erro}</div>}
    </div>
  );
}
