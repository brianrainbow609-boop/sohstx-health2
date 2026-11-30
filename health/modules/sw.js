const CACHE='sohstx-health-modules-v1';

const modules=['vitals','activity','nutrition','sleep','wellness'];

const assets=[
    '/health/modules/',
    '/health/modules/index.html',
    '/health/modules/ui.mjs',
    '/health/modules/model.mjs',
    '/health/modules/storage.mjs',
    '/health/modules/backup.mjs',
    '/health/modules/legacy.mjs',
    '/health/modules/pwa.mjs',
    '/health/modules/icon-192.png',
    '/health/modules/icon-512.png',
    '/portal.css',
    '/sohstx-brand.css',
    '/apps/hub.css',
    ...modules.map(id=>`/health/modules/${id}.webmanifest`),
    ...modules.map(id=>`/health/modules/?module=${id}`)
];

self.addEventListener('install',event=>{
    event.waitUntil(
        caches.open(CACHE).then(cache=>cache.addAll(assets))
    );
});

self.addEventListener('activate',event=>{
    event.waitUntil((async()=>{
        for(const key of await caches.keys()){
            if(key.startsWith('sohstx-health-modules-') &&
               key!==CACHE)
                await caches.delete(key);
        }
        await self.clients.claim();
    })());
});

self.addEventListener('fetch',event=>{
    const request=event.request;
    const url=new URL(request.url);

    if(request.method!=='GET' ||
       url.origin!==self.location.origin ||
       !assets.includes(url.pathname+url.search))
        return;

    event.respondWith((async()=>{
        try{
            const response=await fetch(request);

            if(response.ok){
                const cache=await caches.open(CACHE);
                await cache.put(request,response.clone());
            }

            return response;
        }catch{
            const cache=await caches.open(CACHE);
            return await cache.match(request) ||
                new Response('Offline asset unavailable',{status:503});
        }
    })());
});
