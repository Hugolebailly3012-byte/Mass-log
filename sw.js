const V='muscu-13',F=['./','index.html','base.js','config.js','manifest.json','icone-192.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('muscu-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url),moi=u.origin===location.origin,police=/^fonts\.g/.test(u.hostname);
  if(e.request.method!=='GET'||!moi&&!police)return;
  const garde=r=>{if(r.ok||r.type==='opaque'){const c=r.clone();e.waitUntil(caches.open(V).then(x=>x.put(e.request,c)))}return r};
  e.respondWith(police?caches.match(e.request).then(r=>r||fetch(e.request).then(garde)):fetch(e.request,{cache:'no-cache'}).then(garde).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('index.html'))));
});
