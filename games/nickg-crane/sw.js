const prefix = 'sohstx-nickg-crane-';
const version = prefix + 'v2';
const files = [
  './', './index.html', './install.html', './manifest.webmanifest', './style.css',
  './calculator.html', './calculator.css', './calculator.mjs', './rigging-math.mjs',
  './game.mjs', './model.mjs', './save.mjs', './yard.mjs', './sprite.mjs', './icon192.png', './icon512.png',
  '/games/install.js', '/games/shared/controls.css', '/games/shared/game-kit.mjs',
  '/games/shared/touch-controls.mjs', '/games/shared/monetization/index.mjs',
  '/games/shared/monetization/config.mjs', '/games/shared/monetization/guard.mjs'
];
const allow = new Set(files.map(file => new URL(file, self.registration.scope).href));
self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(files)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith(prefix) && key !== version).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  if (['install', 'calculator'].some(page => url.href === self.registration.scope + page)) url.pathname += '.html';
  if (!allow.has(url.href)) return;
  event.respondWith(fetch(event.request).catch(async () => {
    const cache = await caches.open(version);
    const saved = await cache.match(url.href);
    if (!saved) return Response.error();
    // The asset host can canonicalize .html URLs while precaching.
    if (saved.redirected && event.request.mode === 'navigate') {
      return new Response(saved.body, { status: saved.status, headers: saved.headers });
    }
    return saved;
  }));
});
