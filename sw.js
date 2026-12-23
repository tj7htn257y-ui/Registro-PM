const CACHE='registro-pm-v1-10';
const FILES=['./','index.html','app.js','supabase-config.js','manifest.json','icons/icon.svg','icons/6ff07952-1f13-a795-c02e-0633ff0e65e0.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  // Nunca guardar respostas de login/API do Supabase no cache do PWA.
  if(e.request.method!=='GET'||url.origin!==self.location.origin)return;
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(resp=>{
    const copy=resp.clone();
    caches.open(CACHE).then(c=>c.put(e.request,copy));
    return resp;
  })));
});
