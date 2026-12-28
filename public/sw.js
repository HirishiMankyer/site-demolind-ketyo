// Service worker do Demolind Ketyo: recebe os avisos no celular/computador.
const CACHE = 'dk-v4';
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/offline.html', '/icone-192.png']))); });
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

// Sem internet: mostra a última cópia da página (ou o aviso). Arquivos do site ficam guardados.
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const url = new URL(r.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/_next/static/') || /\.(png|svg|ico|woff2?)$/.test(url.pathname)) {
    e.respondWith(caches.match(r).then((c) => c || fetch(r).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then((x) => x.put(r, cp)); } return res; })));
    return;
  }
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then((res) => {
      if (res.ok && !url.pathname.startsWith('/equipe') && !url.pathname.startsWith('/conta')) { const cp = res.clone(); caches.open(CACHE).then((x) => x.put(r, cp)); }
      return res;
    }).catch(async () => (await caches.match(r)) || caches.match('/offline.html')));
  }
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { titulo: 'Demolind Ketyo', texto: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Demolind Ketyo', {
    body: d.texto || '', icon: '/icone-192.png', badge: '/icone-badge.png', tag: d.tag || (d.id ? 'dk-' + d.id : undefined), renotify: !!d.tag,
    requireInteraction: true, vibrate: [120, 60, 120], timestamp: Date.now(),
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
