const CACHE_NAME='rashdy-games-v19';
const CORE=['/','/index.html','/rashdy-db.js?v=14','/redesign.css?v=3','/ui-crap.css?v=2','/rashdy-enhance.js?v=2','/game-skin.css?v=1','/arena.html','/football-data.json','/manifest.webmanifest','/icons/icon.svg','/profile.html','/admin.html','/friends.html','/store.html'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE_NAME).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET') return;
  const url=new URL(event.request.url);
  if(url.origin!==location.origin) return;
  if(event.request.mode==='navigate'){
    event.respondWith(fetch(event.request).then(response=>{
      if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put('/index.html',copy));}
      return response;
    }).catch(()=>caches.match('/index.html').then(response=>response||caches.match('/'))));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request).then(response=>{
    if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(event.request,copy));}
    return response;
  }).catch(()=>caches.match('/index.html'))));
});
