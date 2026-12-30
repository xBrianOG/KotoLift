const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const index=require('../src/content/pronunciationBankIndex.json');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--mute-audio']});
 const ctx=await browser.newContext({viewport:{width:393,height:690},isMobile:true,hasTouch:true,serviceWorkers:'allow'});
 const page=await ctx.newPage();const app=process.env.APP_URL||'http://127.0.0.1:4189/';
 await page.goto(app);
 await page.evaluate(()=>navigator.serviceWorker.ready);
 await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
 const urls=Object.values(index.ja).slice(0,2).map(name=>'/assets/pronunciation-v3/ja/'+name);
 // Test an uncached Range request first: a 206 must not be put into CacheStorage.
 const fresh=await page.evaluate(async url=>{
  const r=await fetch(url,{headers:{Range:'bytes=0-63'}});
  return {status:r.status,range:r.headers.get('content-range'),size:(await r.arrayBuffer()).byteLength};
 },urls[0]);
 assert.equal(fresh.status,206);assert.match(fresh.range,/^bytes 0-63\/\d+$/);assert.equal(fresh.size,64);
 const full=await page.evaluate(async url=>{const r=await fetch(url);const b=new Uint8Array(await r.arrayBuffer());return {status:r.status,size:b.length,prefix:[...b.slice(0,64)]};},urls[1]);
 assert.equal(full.status,200);assert(full.size>2000);
 await ctx.setOffline(true);
 const cached=await page.evaluate(async url=>{const r=await fetch(url,{headers:{Range:'bytes=0-63'}});return {status:r.status,range:r.headers.get('content-range'),prefix:[...new Uint8Array(await r.arrayBuffer())]};},urls[1]);
 assert.equal(cached.status,206);assert.equal(cached.range,`bytes 0-63/${full.size}`);assert.deepEqual(cached.prefix,full.prefix);
 await ctx.setOffline(false);
 console.log('Service worker: fresh 206 succeeds, complete cached MP3 serves byte-identical offline ranges.');
 await browser.close();
})().catch(err=>{console.error(err);process.exit(1);});
