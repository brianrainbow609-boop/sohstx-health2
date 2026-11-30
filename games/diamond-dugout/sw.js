const cacheName = 'sohstx-diamond-dugout-v1';
const shell = [
  './', './index.html', './install.html', './style.css', './app.mjs', './sim.mjs',
  './manifest.webmanifest', './icon-192.png', './icon-512.png',
  '/games/install.js', '/games/shared/controls.css', '/games/art/diamond-dugout.webp'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('sohstx-diamond-dugout-') && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    if (request.mode === 'navigate') {
      try {
        const response = await fetch(request);
        if (response.ok) return response;
      } catch {}
      const exact = await cache.match(request, { ignoreSearch: true });
      if (exact) return exact;
      const fallback = new URL(request.url).pathname.endsWith('/install') ? './install.html' : './';
      return await cache.match(fallback) ?? Response.error();
    }
    return await cache.match(request) ?? fetch(request);
  })());
});
