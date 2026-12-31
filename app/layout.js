import './globals.css';
// fontes servidas pelo próprio site (sem pedir nada ao Google)
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/noto-serif/400.css';
import '@fontsource/noto-serif/700.css';
import '@fontsource/noto-serif/400-italic.css';
import Topbar from '../components/Topbar';
import Presenca from '../components/Presenca';
import RegistrarSW from '../components/RegistrarSW';
import { clienteServidor } from '../lib/supabase/server';
import { getViewer, bloqueio } from '../lib/viewer';
import TelaBloqueio from '../components/TelaBloqueio';
import AceitarRegras from '../components/AceitarRegras';
import { PedirCodigo, ExigirDoisFatores } from '../components/DoisFatores';
import { regrasDoSite, precisaAceitar } from '../lib/regras';
import { supabaseLigado } from '../lib/supabase/env';

export const metadata = {
  title: { default: 'Demolind Ketyo', template: '%s · Demolind Ketyo' },
  description: 'Site oficial da Light Novel/RPG Demolind Ketyo',
  appleWebApp: { capable: true, title: 'D.K.', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false }
};

export default async function RootLayout({ children }) {
  const v = await getViewer();
  const temaConta = v?.perfil?.tema || '';
  // O tema salvo na conta vale em qualquer aparelho; sem conta, vale o do navegador.
  const themeScript = `try{var c=${JSON.stringify(temaConta)};var t=c||localStorage.getItem('dk-tema');if(c)localStorage.setItem('dk-tema',c);document.documentElement.dataset.theme=t==='dark'?'dark':'light'}catch(e){}`;
  // 2FA: sem o código desta sessão, nada do site abre; a equipe precisa ter o 2FA ativo
  const pedirCodigo = !!v?.mfa?.precisaCodigo;
  const exigir2fa = !!v && !pedirCodigo && ['narrador', 'editor'].includes(v.perfil.cargo) && !v.mfa?.ativo;
  const b = pedirCodigo || exigir2fa ? null : bloqueio(v);
  // primeiro acesso (ou regras novas): ler e aceitar as regras antes de usar o site
  const regras = v && !b && !pedirCodigo && !exigir2fa && v.perfil.cargo !== 'narrador' ? await regrasDoSite() : null;
  const aceitar = precisaAceitar(v, regras);
  let naoLidas = 0;
  if (v && !b && !pedirCodigo && !exigir2fa) {
    const { count } = await (await clienteServidor()).from('notificacoes').select('id', { count: 'exact', head: true }).eq('lida', false).not('tipo', 'in', '(acao_sessao,teste,chat_msg)');
    naoLidas = count || 0;
  }
  const viewer = v ? { id: v.id, nome: v.perfil.nome, foto_url: v.perfil.foto_url, cargo: v.perfil.cargo } : null;
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <meta name="theme-color" content="#3c3489" />
      </head>
      <body>
        {pedirCodigo ? <PedirCodigo nome={v.perfil.nome} /> : exigir2fa ? <ExigirDoisFatores nome={v.perfil.nome} cargo={v.perfil.cargo} /> : b ? <TelaBloqueio b={b} nome={v.perfil.nome} /> : <>
          <Topbar viewer={viewer} loginLigado={supabaseLigado} naoLidas={naoLidas} />
          <RegistrarSW />
          {viewer && <Presenca />}
          {aceitar ? <AceitarRegras regras={regras} nome={v.perfil.nome} mudou={(Number(v.perfil.avisos?.regras_site) || 0) > 0} /> : children}
        </>}
      </body>
    </html>
  );
}
