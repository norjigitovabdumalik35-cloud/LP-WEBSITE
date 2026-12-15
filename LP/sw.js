// Bump the suffix when releasing new static assets. Separate app paths on shared hosts.
const PREFIX = 'lp-med-akson:' + self.registration.scope + ':';
const CACHE = PREFIX + 'v3.0.1';
const FILES = [
  'index.html','app.webmanifest','assets/images/logo.png','assets/images/truck.png','assets/images/app-icon.svg',
  'assets/maps/termez.svg','assets/maps/roads.json','assets/fonts/400.woff','assets/fonts/700.woff',
  ...['billing','maps','pickups','portal','style','wizard'].map(name=>'css/'+name+'.css'),
  ...['access','app','billing','config','dispatch','geo','icons','maps','pickups','qr-lib','receipt','store','ui','wizard'].map(name=>'js/'+name+'.js')
];
const base = self.registration.scope;
const allow = new Set(FILES.map(file=>new URL(file,base).href));
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES.map(file=>new Request(new URL(file,base),{cache:'reload'})))));
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const obsolete=(await caches.keys()).filter(k=>k.startsWith(PREFIX)&&k!==CACHE);
    await Promise.all(obsolete.map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||request.headers.has('authorization')||request.headers.has('range'))return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  url.search=''; url.hash='';
  const key=url.href===base ? new URL('index.html',base).href : url.href;
  if(!allow.has(key))return;
  // Network first for current Live Server files. Never cache API responses or third-party map tiles.
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const saved=await cache.match(key);
    const signal=new AbortController();
    const timer=saved?setTimeout(()=>signal.abort(),3500):null;
    try{
      const response=await fetch(request,{signal:signal.signal});
      if(!response.ok && saved && response.status>=500)return saved;
      if(response.ok && !response.redirected && response.type==='basic' && !url.search && !new URL(request.url).search) {
        try{await cache.put(key,response.clone())}catch{/* quota: keep the live response */}
      }
      return response;
    }catch(error){
      if(saved)return saved;
      throw error;
    }finally{clearTimeout(timer)}
  })());
});
