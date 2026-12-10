const CACHE_NAME='rashdy-games-v11';
const CORE=['/','/friends.html','/profile.html','/assets/app.css?v=10','/assets/app.js?v=10','/rashdy-db.js?v=10','/games/dobak.html','/games/deal.html','/games/spywar.html','/games/bridge.js?v=10','/games/bridge.css','/manifest.webmanifest','/icons/icon.svg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE_NAME).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE_NAME).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// Network first so updates show immediately; the cache is the offline fallback
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin) return;
  const page=e.request.mode==='navigate';
  e.respondWith(fetch(e.request).then(res=>{
    if(res.ok){const copy=res.clone();caches.open(CACHE_NAME).then(c=>c.put(e.request,copy));}
    return res;
  }).catch(()=>caches.match(e.request,{ignoreSearch:page}).then(hit=>hit||(page?caches.match('/'):Response.error()))));
});
