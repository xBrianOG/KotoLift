// Exercise actual encoded media on the real app (no mocked audio engine or API).
const {chromium}=require('playwright');const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--mute-audio']});
 const app=process.env.APP_URL||'http://127.0.0.1:4189/';
 for(const variant of ['en','ja','ja-long']){
   const lang=variant==='en'?'en':'ja';
   const japanese=variant==='ja-long'?'別の言い方で説明していただけますか？':'もったいない';
   const english=variant==='ja-long'?'Could you put that another way?':'What a waste';
   const owner='pronunciation-fictional-'+variant;
   const ctx=await browser.newContext({viewport:{width:393,height:690},isMobile:true,hasTouch:true,serviceWorkers:'block'});
   const page=await ctx.newPage();page.setDefaultTimeout(15000);
   const failures=[],external=[];page.on('pageerror',err=>failures.push(err.message));
   await page.route('**/*',async r=>{
     const url=new URL(r.request().url());if(url.origin===new URL(app).origin)return r.continue();
     if(url.hostname!=='kotolift.onrender.com')return r.abort();
     const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
     if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
     external.push(url.pathname);
     if(url.pathname==='/api/study/sync')return r.fulfill({status:200,headers,json:{userId:owner,legacyStatus:'none',states:[],preferences:[{key:'nativeLang',value:lang==='en'?'ja':'en',updatedAt:1},{key:'secondaryLang',value:lang,updatedAt:1},{key:'learningMode',value:'passive',updatedAt:1}],accepted:[],discarded:[],stats:{days:[],points:0},serverTime:Date.now()}});
     if(url.pathname==='/api/flashcards')return r.fulfill({status:200,headers,json:{userId:owner,flashcards:lang==='ja'?[{id:'mottainai-fixture',source_text:japanese,source_lang:'ja',front:japanese,back:JSON.stringify({ja:japanese,en:english,es:''}),created_at:new Date().toISOString(),tags:[]}]:[]}});
     return r.fulfill({status:404,headers,json:{error:'fixture only'}});
   });
   await page.addInitScript(({owner,lang})=>{
     localStorage.setItem('auth.token','fixture-only-never-sent');
     localStorage.setItem('auth.user',JSON.stringify({id:owner,name:'Learner'}));
     localStorage.setItem('sumitomo.interface-language.v1:'+owner,lang==='en'?'ja':'en');
     window.__mediaEvents=[];window.__nativeCalls=0;
     const original=HTMLMediaElement.prototype.play;
     HTMLMediaElement.prototype.play=function(){
       const player=this;
       player.addEventListener('ended',()=>window.__mediaEvents.push({src:player.currentSrc,duration:player.duration,position:player.currentTime,rate:player.playbackRate}),{once:true});
       return original.call(this);
     };
     Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[],speak:()=>window.__nativeCalls++,cancel:()=>{}}});
   },{owner,lang});
   await page.goto(app);
   if(lang==='en'){
     await page.getByText('今日の英語',{exact:true}).click();
     await page.getByRole('heading',{name:'英会話ステップ学習'}).waitFor();
     await page.getByRole('button',{name:'レッスンを始める'}).click();
     await page.getByRole('heading',{name:'Nice to meet you.',exact:true}).waitFor();
     const listen=page.getByRole('button',{name:'音声を聞く'});
     await listen.click();
     if(await page.getByText('音声を準備しています。少し待ってからもう一度タップしてください。').isVisible()){
       await page.getByText('音声の準備ができました。再生ボタンをタップしてください。').waitFor();
       await listen.click();
     }
   }else{
     await page.getByRole('navigation',{name:'Main navigation'}).getByRole('button',{name:'Study'}).click();
     await page.getByRole('button',{name:'Free practice'}).click();
     await page.getByRole('button',{name:/Tap to reveal/}).click();
     assert.equal(await page.getByRole('combobox',{name:'Speaking language'}).inputValue(),'ja');
     await page.getByRole('button',{name:'Listen'}).click();
   }
   await page.waitForFunction(()=>window.__mediaEvents.length===1);
   const media=await page.evaluate(()=>window.__mediaEvents[0]);
   assert(media.duration>0.4&&media.duration<15&&media.position>0.4,JSON.stringify(media));
   assert.equal(await page.evaluate(()=>window.__nativeCalls),0);
   assert.equal(media.rate,1);
   assert(media.src.includes(variant==='ja'?'/assets/pronunciation-mottainai-v3.mp3':`/assets/pronunciation-v3/${lang}/`),media.src);
   await page.getByRole('button',{name:lang==='en'?'ゆっくり再生':'Slow playback'}).click();
   await page.getByRole('button',{name:lang==='en'?'音声を聞く':'Listen'}).click();
   await page.waitForFunction(()=>window.__mediaEvents.length===2);
   const second=await page.evaluate(()=>window.__mediaEvents[1]);
   assert.equal(second.rate,0.8);
   assert(!external.some(p=>/tts|explain/.test(p)));assert.deepEqual(failures,[]);
   console.log(variant+' real MP3 decoded and played '+media.duration.toFixed(2)+'s; no device synthesis or paid endpoint');
   await ctx.close();
 }
 await browser.close();
})().catch(err=>{console.error(err);process.exit(1);});
