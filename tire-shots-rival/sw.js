const CACHE='sohstx-tire-shop-rivals-v7';
const CORE=[
 './','./index.html','./install.html','./rivals.css?v=20261127a','./garage.css',
 './garage.mjs','./garage-art.mjs','./arena.mjs','./combat.mjs','./motion.mjs',
 './manifest.webmanifest','./icon-192.png','./icon-512.png','./roster/index.json',
 '/sohstx-brand.css','/games/install.js','/games/shared/controls.css','/games/shared/legacy-storage.js'
];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await cache.addAll(CORE.map(url=>new Request(new URL(url,self.location.href),{cache:'reload'})));
 const roster=await (await cache.match('./roster/index.json')).json();
 await cache.addAll(roster.fighters.map(f=>'./roster/motion/'+encodeURIComponent(f.id)+'.png'));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(key=>key.startsWith('sohstx-tire-shop-rivals-')&&key!==CACHE).map(key=>caches.delete(key)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const request=event.request;
 const url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 if(request.mode==='navigate'&&!url.pathname.startsWith(new URL(self.registration.scope).pathname))return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  const hit=await cache.match(request,{ignoreSearch:request.mode==='navigate'});
  return hit||fetch(request);
 })());
});
