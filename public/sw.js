const CACHE_NAME = 'virtual-closet-pwa-v24';
const CORE_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_SHELL).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const oldKeys = keys.filter((k) => k !== CACHE_NAME);
      await Promise.all(oldKeys.map((k) => caches.delete(k)));
      await self.clients.claim();
      if (oldKeys.some((k) => /-v(1\d|20|21)$/.test(k))) {
        const winClients = await self.clients.matchAll({ type: 'window' });
        for (const client of winClients) {
          client.navigate(client.url).catch(() => undefined);
        }
      }
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isCodeOrDoc =
    request.mode === 'navigate' ||
    url.pathname.includes('/api/') ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.json') ||
    url.pathname.endsWith('/');

  // Network-first (bypassing stale HTTP cache on navigation) so new deploys appear on the very first load
  if (isCodeOrDoc) {
    event.respondWith(
      fetch(request, request.mode === 'navigate' ? { cache: 'no-cache' } : undefined)
        .then((resp) => {
          if (resp && resp.status === 200) {
            const copy = resp.clone();
            void caches.open(CACHE_NAME).then((c) => c.put(request, copy));
          }
          return resp;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          return caches.match('./index.html');
        }),
    );
    return;
  }

  // Stale-while-revalidate for static images, icons, try-on studio sprites, and flat-lay photos
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((resp) => {
          if (resp && resp.status === 200) {
            const copy = resp.clone();
            void caches.open(CACHE_NAME).then((c) => c.put(request, copy));
          }
          return resp;
        })
        .catch(() => cached);
      return cached || networkFetch;
    }),
  );
});
