// Service worker do Demolind Ketyo: recebe os avisos no celular/computador.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { titulo: 'Demolind Ketyo', texto: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Demolind Ketyo', {
    body: d.texto || '', icon: '/icone-192.png', badge: '/icone-badge.png', tag: d.id ? 'dk-' + d.id : undefined,
    data: { link: d.link || '/notificacoes' }
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.link || '/', self.location.origin).href;
  e.waitUntil((async () => {
    const abas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const a of abas) if (a.url.startsWith(self.location.origin)) { await a.focus(); return a.navigate(url); }
    return self.clients.openWindow(url);
  })());
});
