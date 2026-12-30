const CACHE_NAME = 'sumi-study-shell-v18';
const IMMERSION_MEDIA_CACHE = 'sumi-immersion-media-v1';
const IMMERSION_MEDIA_LIMIT = 24;
const isImmersionMedia = url => url.origin===self.location.origin && /^\/assets\/immersion\/[^/]+\.mp4$/.test(url.pathname);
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
  // Audio/video elements may request partial content. Cache Storage rejects
  // 206 responses; passing them through avoids turning successful media into
  // network errors. If a complete asset is already cached, serve its range.
  const range=request.headers.get('range');
  if(isPublicAsset(url)&&range){
    event.respondWith((async()=>{
      const cache=await caches.open(isImmersionMedia(url)?IMMERSION_MEDIA_CACHE:CACHE_NAME);
      const full=await cache.match(request.url,{ignoreVary:true});
      const match=/^bytes=(\d*)-(\d*)$/.exec(range);
      if(!full||!match||(!match[1]&&!match[2]))return fetch(request);
      const bytes=await full.arrayBuffer(),size=bytes.byteLength;
      const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
      const end=match[1]&&match[2]?Math.min(size-1,Number(match[2])):size-1;
      if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||start>end)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${size}`}});
      const headers=new Headers(full.headers);headers.delete('Content-Encoding');
      headers.set('Content-Range',`bytes ${start}-${end}/${size}`);headers.set('Content-Length',String(end-start+1));headers.set('Accept-Ranges','bytes');
      return new Response(bytes.slice(start,end+1),{status:206,headers});
    })());return;
  }
  if(isPublicAsset(url))event.respondWith(caches.open(isImmersionMedia(url)?IMMERSION_MEDIA_CACHE:CACHE_NAME).then(async cache=>{const cached=await cache.match(request.url,{ignoreVary:true});if(cached)return cached;const r=await fetch(request);if(r.status===200)try{await cache.put(request,r.clone());if(isImmersionMedia(url)){const entries=await cache.keys();for(const key of entries.slice(0,Math.max(0,entries.length-IMMERSION_MEDIA_LIMIT)))await cache.delete(key);}}catch{/* Cache quota cannot break successful playback. */}return r;}));
});
