// Local browser smoke test with synthetic account, intercepted API and actual local media.
const { chromium }=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
 for(const [width,native,target,ui] of [[393,'en','ja','en'],[320,'ja','en','ja']]){
  const owner='immersion-fixture-'+width,cards=[];let writes=0,unexpected=0;
  const context=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async r=>{
   const u=new URL(r.request().url()),method=r.request().method();
   if(u.origin==='http://127.0.0.1:4191')return r.continue();
   if(u.hostname!=='kotolift.onrender.com'){unexpected++;return r.abort();}
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
   if(method==='OPTIONS')return r.fulfill({status:204,headers});
   if(u.pathname==='/api/study/sync')return r.fulfill({status:200,headers,json:{userId:owner,legacyStatus:'none',states:[],preferences:[{key:'nativeLang',value:native,updatedAt:1},{key:'secondaryLang',value:target,updatedAt:1}],accepted:[],discarded:[],stats:{days:[],points:0},serverTime:Date.now()}});
   if(u.pathname==='/api/flashcards'&&method==='GET')return r.fulfill({status:200,headers,json:{userId:owner,flashcards:cards}});
   if(u.pathname==='/api/flashcards'&&method==='POST'){
    const data=r.request().postDataJSON();writes++;const card={...data,id:'fixture-'+writes,user_id:owner,front:data[data.source_lang],back:JSON.stringify({en:data.en,ja:data.ja,es:data.es}),created_at:new Date().toISOString()};cards.push(card);return r.fulfill({status:201,headers,json:{flashcard:card}});
   }
   return r.fulfill({status:404,headers,json:{error:'fixture only'}});
  });
  await page.addInitScript(({owner,ui})=>{localStorage.setItem('auth.token','fixture-only-never-sent');localStorage.setItem('auth.user',JSON.stringify({id:owner,name:'Learner'}));localStorage.setItem('sumitomo.interface-language.v1:'+owner,ui);},{owner,ui});
  await page.goto('http://127.0.0.1:4191/');await page.locator('.daily-goal').waitFor({timeout:20000});
  await page.locator('.bottom-tab').getByRole('button',{name:ui==='ja'?'学習':'Study',exact:true}).click();
  await page.locator('.study-choice--immersion').click();await page.locator('.immersion-screen').waitFor();
  if(target==='en'){
   await page.locator('.immersion-nav button').nth(1).click();await page.locator('.immersion-search input').fill('Getting around');await page.locator('.immersion-clip-row').click();
  }
  await page.locator('video.immersion-video').waitFor();await page.locator('video').evaluate(async v=>{await v.play();});
  await page.waitForFunction(()=>document.querySelector('video').currentTime>0.3&&document.querySelector('video').readyState>=2);
  await page.locator('.immersion-cue.active').waitFor();
  await page.locator('video').evaluate(v=>v.pause());
  await page.screenshot({path:`/tmp/immersion-feed-${width}.png`,animations:'disabled'});
  // Actual timed subtitles, dictionary asset requests, and explicit bilingual card creation.
  const word=target==='ja'?page.locator('.immersion-word').filter({hasText:'日本'}).first():page.locator('.immersion-word').filter({hasText:'station'}).first();
  await word.click();if(await page.locator('.immersion-context-gloss').count()){await page.locator('.immersion-word-panel').getByRole('button',{name:ui==='ja'?'辞書のほかの意味':'More dictionary meanings'}).click();}await page.locator('.immersion-definition').first().waitFor({timeout:12000});await page.locator('.immersion-definition').first().click();
  await page.screenshot({path:`/tmp/immersion-dictionary-${width}.png`,animations:'disabled'});
  await page.locator('.immersion-word-panel textarea').fill(target==='ja'?'Japan':'駅');await page.locator('.immersion-save-actions .btn-primary').click();
  await page.waitForFunction(()=>document.querySelector('.immersion-save-actions .btn-primary')?.disabled&&/Saved to My Cards|マイカードに保存しました/.test(document.querySelector('.immersion-save-actions .btn-primary')?.textContent));
  assert.equal(writes,1);assert.equal(cards[0].source_lang,target);assert.equal(cards[0].tags[0],'immersion');assert.match(cards[0].notes,/Immersion clip:/);assert.match(cards[0].notes,/Context:/);
  await page.locator('.immersion-word-header button').click();
  await page.locator('.bottom-tab').getByRole('button',{name:ui==='ja'?'マイカード':'My Cards',exact:true}).click();
  await page.locator('.immersion-card-replay').first().click();await page.locator('video.immersion-video').waitFor();
  await page.waitForFunction(()=>document.querySelector('video').readyState>=1);
  // Explore search and absence of horizontal overflow on the smallest viewport.
  await page.locator('.immersion-nav button').nth(1).click();await page.locator('.immersion-search input').fill(target==='ja'?'日本':'station');assert(await page.locator('.immersion-clip-row').count()>0);
  await page.screenshot({path:`/tmp/immersion-explore-${width}.png`,animations:'disabled'});
  const layout=await page.evaluate(()=>({body:document.body.scrollWidth,viewport:innerWidth,screen:document.querySelector('.immersion-screen').scrollWidth,client:document.querySelector('.immersion-screen').clientWidth}));assert(layout.body<=layout.viewport+1,JSON.stringify(layout));assert(layout.screen<=layout.client+1,JSON.stringify(layout));
  if(width===393){
   await page.locator('.immersion-nav button').nth(2).click();await page.locator('.immersion-import .immersion-levels button').nth(1).click();
   const files=page.locator('.immersion-import input[type=file]');await files.nth(0).setInputFiles('public/assets/immersion/ja-introductions.mp4');
   await files.nth(1).setInputFiles({name:'ja.srt',mimeType:'text/plain',buffer:Buffer.from('1\n00:00:00,000 --> 00:00:02,000\nはじめまして。')});
   await files.nth(2).setInputFiles({name:'en.vtt',mimeType:'text/vtt',buffer:Buffer.from('WEBVTT\n\n00:00.000 --> 00:02.000\nNice to meet you.')});
   await page.locator('.immersion-consent input').check();await page.locator('.immersion-import button[type=submit]').click();await page.locator('video.immersion-video').waitFor();
   assert.match(await page.locator('video').getAttribute('src'),/^blob:/);await page.locator('video').evaluate(async v=>await v.play());await page.waitForFunction(()=>document.querySelector('video').currentTime>.2);assert.match(await page.locator('.immersion-transcript').innerText(),/Nice to meet you/);
   console.log('PASS local authorized SRT and VTT import, no external request');
  }
  assert.equal(unexpected,0);assert.deepEqual(errors,[]);
  console.log('PASS',width,target,ui,'real local video, timed cues, dictionary save, context replay, explore, layout');await context.close();
 }
 await browser.close();
})().catch(err=>{console.error(err.stack||err);process.exit(1)});
