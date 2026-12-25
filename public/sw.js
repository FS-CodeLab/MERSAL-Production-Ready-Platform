const CACHE_NAME="mersal-shell-v4";
const OFFLINE_URL="/offline.html";
self.addEventListener("install",event=>{event.waitUntil((async()=>{const c=await caches.open(CACHE_NAME);await c.addAll([OFFLINE_URL]);await self.skipWaiting();})());});
self.addEventListener("activate",event=>{event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith("mersal-shell-")&&k!==CACHE_NAME).map(k=>caches.delete(k)));await self.clients.claim();})());});
self.addEventListener("message",event=>{if(event.data?.type==="SKIP_WAITING")self.skipWaiting();});
self.addEventListener("fetch",event=>{
 const req=event.request;if(req.method!=="GET")return;
 const url=new URL(req.url);if(url.origin!==self.location.origin)return;
 if(/^\/(rest|functions|storage)\/v1\//.test(url.pathname))return;
 if(url.pathname.startsWith("/auth/"))return;
 if(req.mode==="navigate"){
  event.respondWith(fetch(req).then(async response=>{if(response.ok){const c=await caches.open(CACHE_NAME);c.put(req,response.clone());}return response;}).catch(async()=> (await caches.match(req))||(await caches.match(OFFLINE_URL))));
  return;
 }
 if(/\.(?:html|css|js|svg|png|webp|woff2?)$/i.test(url.pathname)){
  event.respondWith(caches.open(CACHE_NAME).then(async cache=>{
   const cached=await cache.match(req);
   const fresh=fetch(req).then(response=>{if(response.ok)cache.put(req,response.clone());return response;}).catch(()=>cached);
   return cached||fresh;
  }));
 }
});