// Only static, unauthenticated offline shell assets may enter CacheStorage.
const CACHE='roottrainer-offline-v2';
const SHELL=['/offline.html','/offline-store.js','/offline-workspace.js'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await cache.addAll(SHELL.map(path=>new Request(path,{cache:'reload',credentials:'omit'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(k=>k.startsWith('roottrainer-offline-')&&k!==CACHE).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=='GET'||u.origin!==self.location.origin||u.pathname.startsWith('/api/'))return;
 if(!u.search&&SHELL.includes(u.pathname)&&req.mode!=='navigate'){
  event.respondWith(caches.open(CACHE).then(c=>c.match(u.pathname)).then(r=>r||fetch(req)));return;
 }
 if(req.mode==='navigate'&&u.pathname!=='/lessons.mjs'&&u.pathname!=='/reference.mjs'){
  event.respondWith(fetch(req,{cache:'no-store'}).catch(async()=>{
   const cache=await caches.open(CACHE);
   return await cache.match('/offline.html')||new Response('Reconnect to RootTrainer.',{status:503,headers:{'Content-Type':'text/plain'}});
  }));
 }
});
