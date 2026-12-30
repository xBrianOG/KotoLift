// Real mobile-width application, fictional account + intercepted private storage/API.
// Existing approved MP3 samples exercise genuine browser media decoding, not voice
// model linguistic accuracy (generation benchmark is separate). Nothing hits production.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--mute-audio']});
 const app=process.env.APP_URL||'http://127.0.0.1:4197/';
 const assetRoot=path.resolve(__dirname,'../public/assets');
 const jaFile=fs.readFileSync(path.join(assetRoot,'pronunciation-mottainai-v3.mp3'));
 const enFile=fs.readFileSync(path.join(assetRoot,'pronunciation-v3/en/0eaa523b08690250307c.mp3'));
 try{
   for(const viewport of [{width:320,height:568},{width:393,height:690}]){
     const owner='fictional-private-audio',ja='固有のテストフレーズです。',en='A unique fixture sentence';
     const ctx=await browser.newContext({viewport,isMobile:true,hasTouch:true,serviceWorkers:'block'});
     const page=await ctx.newPage();page.setDefaultTimeout(20000);
     const failures=[],requests=[];let jaPolls=0;
     page.on('pageerror',err=>failures.push(err.message));
     await page.route('**/*',async r=>{
       const u=new URL(r.request().url()),method=r.request().method();
       if(u.origin===new URL(app).origin)return r.continue();
       const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
       if(u.hostname==='fictional-storage.invalid'){
         requests.push(u.pathname);
         return r.fulfill({status:200,headers:{...headers,'Content-Type':'audio/mpeg'},body:u.pathname.includes('/ja')?jaFile:enFile});
       }
       if(u.hostname!=='kotolift.onrender.com')return r.abort();
       if(method==='OPTIONS')return r.fulfill({status:204,headers});
       requests.push(u.pathname);
       const reply=(json,status=200)=>r.fulfill({status,headers,json});
       if(u.pathname==='/api/study/sync')return reply({userId:owner,legacyStatus:'none',states:[],preferences:[{key:'nativeLang',value:'en',updatedAt:1},{key:'secondaryLang',value:'ja',updatedAt:1},{key:'learningMode',value:'passive',updatedAt:1}],accepted:[],discarded:[],stats:{days:[],points:0},serverTime:Date.now()});
       if(u.pathname==='/api/flashcards')return reply({userId:owner,flashcards:[{id:'card-fixture',user_id:owner,source_lang:'ja',ja,en,front:ja,back:JSON.stringify({ja,en}),created_at:new Date().toISOString(),tags:[]}]});
       if(u.pathname==='/api/pronunciation/card-fixture/ja')return reply(++jaPolls===1?{status:'pending',text:ja}:{status:'ready',text:ja,url:'https://fictional-storage.invalid/ja.mp3?token=fictional',expiresIn:900});
       if(u.pathname==='/api/pronunciation/card-fixture/en')return reply({status:'ready',text:en,url:'https://fictional-storage.invalid/en.mp3?token=fictional',expiresIn:900});
       return reply({error:'fixture only'},404);
     });
     await page.addInitScript(owner=>{
       localStorage.setItem('auth.token','fixture-only-never-sent');localStorage.setItem('auth.user',JSON.stringify({id:owner,name:'Learner'}));
       localStorage.setItem('sumitomo.interface-language.v1:'+owner,'en');
       window.__media=[];window.__nativeCalls=0;
       const original=HTMLMediaElement.prototype.play;
       HTMLMediaElement.prototype.play=function(){const player=this;player.addEventListener('ended',()=>window.__media.push({src:player.currentSrc,duration:player.duration,position:player.currentTime}),{once:true});return original.call(this);};
       Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[],speak:()=>window.__nativeCalls++,cancel:()=>{}}});
     },owner);
     await page.goto(app);
     await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'Study'}).click();
     await page.getByRole('button',{name:'Free practice'}).click();
     await page.getByRole('button',{name:/Tap to reveal/}).click();
     await page.getByText('Preparing pronunciation…',{exact:true}).waitFor();
     const listen=page.getByRole('button',{name:'Listen'});
     assert(await listen.isDisabled());
     await page.waitForFunction(()=>!document.querySelector('[aria-label="Listen"]')?.disabled);
     await listen.click();await page.waitForFunction(()=>window.__media.length===1);
     await page.getByRole('combobox',{name:'Speaking language'}).selectOption('en');
     assert.equal(await listen.isDisabled(),false,'other language was prefetched');
     await listen.click();await page.waitForFunction(()=>window.__media.length===2);
     const media=await page.evaluate(()=>window.__media);
     assert(media[0].src.includes('/ja.mp3')&&media[1].src.includes('/en.mp3'));
     assert(media.every(m=>m.duration>0.4&&m.position>0.4));
     assert.equal(await page.evaluate(()=>window.__nativeCalls),0);
     assert(!requests.some(p=>/\/api\/tts/.test(p)));assert.deepEqual(failures,[]);
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
     assert.equal(requests.filter(p=>p==='/api/pronunciation/card-fixture/en').length,1);
     console.log(viewport.width+'px: genuine cached MP3 playback in both languages, pending state, switch prefetched, no robotic fallback or overflow');
     await ctx.close();
   }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exit(1);});
