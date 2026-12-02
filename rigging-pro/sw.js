const PREFIX = 'nickg-rigging-pro-shell-';
const CACHE = PREFIX + '1';
const shell = new URL('./', self.registration.scope).href;
const assets = new Set([
  './', './index.html', './style.css', './app.mjs', './math.mjs', './models.mjs',
  './records.mjs', './manifest.webmanifest', './icon-192.png', './icon-512.png',
].map(path => new URL(path, shell).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll([...assets])));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  url.hash = '';
  const key = url.href;
  if (!assets.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(key)) ?? fetch(event.request);
  })());
});
