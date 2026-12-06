// Only static, unauthenticated offline shell assets may enter CacheStorage.
const CACHE='roottrainer-offline-v4';
const SHELL=['/offline.html','/offline-store.js','/offline-workspace.js','/sounds.js'];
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
   const saved=await cache.match('/offline.html');
   if(!saved)return new Response('Reconnect to RootTrainer.',{status:503,headers:{'Content-Type':'text/plain'}});
   // Cloudflare's HTML canonicalization redirects /offline.html to /offline.
   // Returning that cached redirected Response to a manual-redirect navigation
   // is a network error under Fetch's respondWith rules. Construct a fresh
   // same-origin shell response, preserving CSP and other security headers.
   const headers=new Headers(saved.headers);
   for(const key of ['Content-Encoding','Content-Length','Location'])headers.delete(key);
   return new Response(saved.body,{status:saved.status,headers});
  }));
 }
});
