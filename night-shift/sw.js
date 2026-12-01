const cacheName = 'sohstx-night-shift-v7';
const shared = ['/sohstx-brand.css', '/games/hub.css', '/games/install.js', '/games/shared/controls.css', '/games/shared/touch-controls.mjs'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...shared,'/night-shift/install.html','./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('sohstx-night-shift-') && key !== cacheName).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || (!event.request.url.startsWith(self.registration.scope) && !(new URL(event.request.url).origin===self.location.origin && shared.includes(new URL(event.request.url).pathname)))) return;
  event.respondWith(fetch(event.request).catch(() => caches.open(cacheName).then(cache => cache.match(event.request))));
});
