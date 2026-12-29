const CACHE_NAME = 'sumi-study-shell-v5';
const SHELL = '/';
const isPublicAsset = url => url.origin===self.location.origin && (url.pathname.startsWith('/assets/') || ['/manifest.json','/Logo.png','/favicon.ico'].includes(url.pathname));
async function cacheShell(response) {
  const html=await response.clone().text();
  const assets=[...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map(m=>new URL(m[1],self.location.origin)).filter(isPublicAsset);
  const cache=await caches.open(CACHE_NAME);
  // Cache all required assets before replacing the old shell entry.
  await Promise.all(assets.map(async url=>{const r=await fetch(url.href);if(!r.ok)throw Error('Missing shell asset');await cache.put(url.href,r);}));
  await cache.put(SHELL,response);
}
self.addEventListener('install',event=>{event.waitUntil(fetch(SHELL,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Shell unavailable');return cacheShell(r);}));self.skipWaiting();});
self.addEventListener('activate',event=>{event.waitUntil(Promise.all([caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE_NAME&&(k.startsWith('sumi-study-shell-')||k.startsWith('koto-lift-v'))).map(k=>caches.delete(k)))),self.clients.claim()]));});
self.addEventListener('fetch',event=>{const request=event.request,url=new URL(request.url);if(request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
  // Never cache OAuth callbacks, account URLs or arbitrary authenticated responses.
  if(request.mode==='navigate'&&url.pathname==='/'){
    if(url.searchParams.has('auth_token')||url.searchParams.has('auth_error'))return;
    const network=fetch(request);event.respondWith(network.catch(async()=>{const cache=await caches.open(CACHE_NAME);return (await cache.match(SHELL))||Response.error();}));
    event.waitUntil(network.then(r=>r.ok?cacheShell(r.clone()):undefined).catch(()=>undefined));return;
  }
  if(isPublicAsset(url))event.respondWith(caches.open(CACHE_NAME).then(async cache=>{const cached=await cache.match(request.url,{ignoreVary:true});if(cached)return cached;const r=await fetch(request);if(r.ok)await cache.put(request,r.clone());return r;}));
});
