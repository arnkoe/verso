// Fichiers dont le contenu change sans que leur adresse change, pour simuler un PDF ou
// une image remplacés sur le disque. projection-checks.js les range dans le cache
// « verso-disk » ; comme le protocole asset de Tauri, les paramètres de l'adresse sont
// ignorés.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (!url.pathname.includes('/tests/fixtures/disk/')) return;
  e.respondWith((async () => {
    const file = await (await caches.open('verso-disk')).match(url.origin + url.pathname);
    return file || new Response('', { status: 404 });
  })());
});
