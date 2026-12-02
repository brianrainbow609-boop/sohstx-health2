const prefix = 'sohstx-hockey-';
const version = prefix + 'v4';
const shell = [
  './', './install.html', './style.css', './game.mjs', './rules.mjs',
  './engine/game-loop.mjs', './sprites.mjs', './manifest.webmanifest',
  './icon-192.png', './icon-512.png', '/games/install.js', '/games/shared/controls.css',
  '/games/shared/monetization/index.mjs', '/games/shared/monetization/config.mjs',
  '/games/shared/monetization/guard.mjs', '/games/shared/game-kit.mjs', '/games/shared/touch-controls.mjs', './sprites/bev.png', './sprites/london.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(shell)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith(prefix) && key !== version).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode !== 'navigate' && !shell.some(file => url.pathname === new URL(file, self.registration.scope).pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(version);
    if (request.mode === 'navigate') {
      try {
        const response = await fetch(request);
        if (response.ok || response.type === 'opaqueredirect') return response;
      } catch {}
      const base = new URL(self.registration.scope).pathname;
      const page = url.pathname.slice(base.length);
      const entry = /^install(?:\.html)?$/.test(page) ? './install.html' : !page || page === 'index.html' ? './' : null;
      const saved = entry && await cache.match(entry);
      if (!saved) return Response.error();
      return saved.redirected ? new Response(saved.body, { status: saved.status, headers: saved.headers }) : saved;
    }
    return await cache.match(request, { ignoreSearch: true }) ?? fetch(request);
  })());
});
