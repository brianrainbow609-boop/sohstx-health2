const version='37',prefix='tempest-delver-',cacheName=prefix+'v'+version;
const shared=['/sohstx-brand.css','/games/shared/legacy-storage.js','/games/shared/controls.css','/games/shared/touch-controls.mjs'];
const campaignModules=['campaign.mjs','campaign-model.mjs','campaign-backup.mjs','campaign-archive.mjs'].map(file=>'./'+file+'?v='+version);
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll([...shared,...campaignModules,'./','./index.html','./install.html','./game.js','./style.css','./dungeon.js','./delver-model.mjs','./delver-renderer.mjs','./delver-3d.mjs','./hector.webp','./erasmo.webp','./crew.webp','./monsters.webp','./icon192.png','./icon512.png','./manifest.webmanifest'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(prefix)&&key!==cacheName).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||(!event.request.url.startsWith(self.registration.scope)&&!shared.includes(new URL(event.request.url).pathname)))return;
 event.respondWith(fetch(event.request).catch(()=>caches.open(cacheName).then(cache=>cache.match(event.request,{ignoreSearch:true}))));
});
