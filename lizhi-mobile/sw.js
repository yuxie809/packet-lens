const SHELL='lizhi-mobile-v1.3';
const FILES=['./','./index.html','./song-dongye.json','./yao-shisan.json','./manifest.webmanifest','./icon.svg','./apple-touch-icon.png'];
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
  event.respondWith((async()=>{
    const cache=await caches.open(SHELL);
    try{
      const response=await fetch(event.request,{cache:'no-cache'});
      if(response.ok)await cache.put(url.pathname,response.clone()).catch(()=>{});
      return response;
    }catch(error){
      const cached=await cache.match(url.pathname);
      if(cached)return cached;
      throw error;
    }
  })());
});
