const cacheName = 'tloves-city-v7';
const shell = [
  './', './index.html', './city.html', './city.css', './city.mjs', './city-model.mjs', './city-economy.mjs', './city-art.mjs',
  './install.html', './icon192.png', './icon512.png', './manifest.webmanifest',
  '/sohstx-brand.css', '/games/shared/controls.css', '/games/shared/legacy-storage.js',
  '/games/shared/game-kit.mjs', '/games/shared/monetization/index.mjs',
  '/games/shared/monetization/config.mjs', '/games/shared/monetization/guard.mjs',
];
const shellUrls = new Set(shell.map(path => new URL(path, self.registration.scope).href));
const pageAliases = new Map(['city', 'install'].map(name => [
  new URL('./' + name, self.registration.scope).href,
  new URL('./' + name + '.html', self.registration.scope).href,
]));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(shell.map(path => new Request(new URL(path, self.registration.scope), { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('tloves-city-') && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  const key = pageAliases.get(url.href) ?? url.href;
  if (!shellUrls.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const response = await cache.match(key);
    if (!response) return fetch(event.request);
    // Static hosts can redirect .html to a canonical URL during precaching.
    if (response.redirected && event.request.mode === 'navigate') {
      return new Response(response.body, { status: response.status, headers: response.headers });
    }
    return response;
  })());
});
