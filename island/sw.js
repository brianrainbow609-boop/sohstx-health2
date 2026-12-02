const cacheName='sohstx-island-v5';
const files=[
  './','./index.html','./install.html','./manifest.webmanifest','./icon-192.png','./icon-512.png',
  './style.css','./play.mjs','./world.mjs','./model.mjs','./renderer.mjs','./sound.mjs',
  '/sohstx-brand.css','/games/hub.css','/games/install.js','/games/shared/controls.css',
  '/games/shared/legacy-storage.js','/games/shared/touch-controls.mjs'
];
const assets=new Set(files.map(path=>new URL(path,self.location.href).pathname));
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files.map(path=>new Request(path,{cache:'reload'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys
    .filter(key=>key.startsWith('sohstx-island-')&&key!==cacheName)
    .map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin||!assets.has(url.pathname))return;
  event.respondWith(caches.open(cacheName)
    .then(cache=>cache.match(event.request,{ignoreSearch:true}))
    .then(hit=>hit||fetch(event.request)));
});
