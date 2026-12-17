const CACHE="mersal-static-v1";
self.addEventListener("install",event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(["/manifest.webmanifest","/icons/mersal.svg"])));self.skipWaiting();});
self.addEventListener("activate",event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))));self.clients.claim();});
self.addEventListener("fetch",event=>{const request=event.request;const url=new URL(request.url);if(request.method!=="GET"||url.origin!==self.location.origin)return;if(url.pathname.startsWith("/api/")||url.pathname.includes("supabase")||url.pathname.startsWith("/customer")||url.pathname.startsWith("/portal")||url.pathname.startsWith("/admin"))return;if(url.pathname.startsWith("/_next/static/")||url.pathname==="/manifest.webmanifest"||url.pathname.startsWith("/icons/")){event.respondWith(caches.match(request).then(hit=>hit||fetch(request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}return response;})));}});

self.addEventListener("push",event=>{
  let data={};try{data=event.data?event.data.json():{};}catch{data={body:event.data?.text()||""};}
  const title=String(data.title||"مِرسال");
  const options={body:String(data.body||"لديك تحديث جديد."),icon:"/icons/mersal.svg",badge:"/icons/mersal.svg",tag:String(data.tag||"mersal-notification"),data:{url:String(data.url||"/")},dir:"rtl",lang:"ar",renotify:false};
  event.waitUntil(self.registration.showNotification(title,options));
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  const target=new URL(event.notification.data?.url||"/",self.location.origin).href;
  event.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(clients=>{
    const existing=clients.find(client=>client.url.startsWith(self.location.origin));
    if(existing){existing.navigate(target);return existing.focus();}
    return self.clients.openWindow(target);
  }));
});
