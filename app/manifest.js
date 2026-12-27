export default function manifest() {
  return {
    name: 'Demolind Ketyo',
    short_name: 'D.K.',
    description: 'Wiki, sessões e Biblioteca da Light Novel/RPG Demolind Ketyo',
    start_url: '/',
    display: 'standalone',
    background_color: '#141414',
    theme_color: '#3c3489',
    lang: 'pt-BR',
    icons: [
      { src: '/icone-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icone-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icone-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  };
}
