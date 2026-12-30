import './globals.css';
import Topbar from '../components/Topbar';
import Presenca from '../components/Presenca';
import RegistrarSW from '../components/RegistrarSW';
import { clienteServidor } from '../lib/supabase/server';
import { getViewer, bloqueio } from '../lib/viewer';
import TelaBloqueio from '../components/TelaBloqueio';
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
  const b = bloqueio(v);
  let naoLidas = 0;
  if (v && !b) {
    const { count } = await (await clienteServidor()).from('notificacoes').select('id', { count: 'exact', head: true }).eq('lida', false).not('tipo', 'in', '(acao_sessao,teste,chat_msg)');
    naoLidas = count || 0;
  }
  const viewer = v ? { id: v.id, nome: v.perfil.nome, foto_url: v.perfil.foto_url, cargo: v.perfil.cargo } : null;
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <meta name="theme-color" content="#3c3489" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Serif:ital,wght@0,400;0,700;1,400&display=swap" />
      </head>
      <body>
        {b ? <TelaBloqueio b={b} nome={v.perfil.nome} /> : <>
          <Topbar viewer={viewer} loginLigado={supabaseLigado} naoLidas={naoLidas} />
          <RegistrarSW />
          {viewer && <Presenca />}
          {children}
        </>}
      </body>
    </html>
  );
}
