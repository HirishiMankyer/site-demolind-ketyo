import './globals.css';
import Topbar from '../components/Topbar';

export const metadata = {
  title: { default: 'Demolind Ketyo', template: '%s · Demolind Ketyo' },
  description: 'Site oficial da Light Novel/RPG Demolind Ketyo'
};

const themeScript = `try{var t=localStorage.getItem('dk-tema');document.documentElement.dataset.theme=t==='dark'?'dark':'light'}catch(e){}`;

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Serif:ital,wght@0,400;0,700;1,400&display=swap" />
      </head>
      <body>
        <Topbar />
        {children}
      </body>
    </html>
  );
}
