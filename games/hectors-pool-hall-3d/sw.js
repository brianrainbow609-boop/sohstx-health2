const PREFIX='sohstx-pool3d-shell-';
const CACHE=PREFIX+'v1';
const urls=[
  '/games/shared/controls.css','./','./index.html','./install.html','./install.mjs','./style.css','./manifest.webmanifest',
  './icon-192.png','./icon-512.png','./game.mjs','./model.mjs','./renderer.mjs',
  '../hectors-pool-hall/pool.mjs','../hectors-pool-hall/rules.mjs',
  '../hectors-pool-hall/arcade-rules.mjs','../hectors-pool-hall/opponent.mjs'
].map(path=>new URL(path,self.registration.scope).href);
const allowed=new Set(urls);

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(PREFIX) && key!==CACHE)
    .map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if (request.method!=='GET') return;
  const url=new URL(request.url);
  if (request.mode==='navigate') url.search='';
  if (!allowed.has(url.href)) return;
  event.respondWith(caches.open(CACHE).then(cache=>cache.match(url.href)).then(response=>response ?? fetch(request)));
});
