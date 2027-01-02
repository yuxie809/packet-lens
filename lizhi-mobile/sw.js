const SHELL='lizhi-mobile-v1.6.2';
const FILES=['./','./index.html','./song-dongye.json','./yao-shisan.json','./manifest.webmanifest','./icon.svg','./apple-touch-icon.png','./night-radio.js','./reader.html'];
const paths=new Set(FILES.map(file=>new URL(file,self.registration.scope).pathname));

self.addEventListener('install',event=>{
  const requests=FILES.map(file=>new Request(new URL(file,self.registration.scope),{cache:'reload'}));
  event.waitUntil(caches.open(SHELL).then(cache=>cache.addAll(requests)).then(()=>self.skipWaiting()));
});

self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys
    .filter(key=>key.startsWith('lizhi-mobile-')&&key!==SHELL)
    .map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});

self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin||event.request.method!=='GET'||!paths.has(url.pathname))return;
  // 从主屏幕启动时先显示本地页面，联网更新不阻塞首屏。
  const cached=caches.match(url.pathname,{cacheName:SHELL}).catch(()=>null);
  const fresh=fetch(event.request,{cache:'no-cache'});
  event.waitUntil(fresh.then(response=>{
    if(!response.ok)return;
    const copy=response.clone();
    return caches.open(SHELL).then(cache=>cache.put(url.pathname,copy));
  }).catch(()=>{}));
  event.respondWith(cached.then(hit=>hit||fresh));
});
