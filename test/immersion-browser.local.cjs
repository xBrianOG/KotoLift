// Local browser smoke test with synthetic account, intercepted API and actual local media.
const { chromium }=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
 for(const [width,native,target,ui] of [[393,'en','ja','en'],[320,'ja','en','ja']]){
  const owner='immersion-fixture-'+width,cards=[];let writes=0,unexpected=0,externalRequests=0;
  const context=await browser.newContext({viewport:{width,height:width===320?568:844},deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});const page=await context.newPage();
  const localRequests=new Set();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async r=>{
   const u=new URL(r.request().url()),method=r.request().method();
   if(u.origin==='http://127.0.0.1:4191'){localRequests.add(u.pathname);return r.continue();}
   if(['www.youtube.com','www.youtube-nocookie.com','upload.wikimedia.org'].includes(u.hostname)){externalRequests++;return r.abort();}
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
  // The external review catalogue is tested through a synthetic official-player
  // adapter. Never fetch the candidate media during automated tests.
  await page.addInitScript(()=>{window.__reviewPlayers=[];window.YT={PlayerState:{PLAYING:1,PAUSED:2},Player:class{
   constructor(el,options){this.options=options;this.t=0;this.muted=false;this.frame=document.createElement('iframe');this.frame.title='Synthetic YouTube player';this.frame.dataset.videoId=options.videoId;el.replaceWith(this.frame);window.__reviewPlayers.push({id:options.videoId,vars:options.playerVars,destroyed:false});this.rec=window.__reviewPlayers.at(-1);setTimeout(()=>options.events.onReady({target:this}),10);}
   playVideo(){this.options.events.onStateChange({target:this,data:1});}pauseVideo(){this.options.events.onStateChange({target:this,data:2});}getCurrentTime(){return this.t;}seekTo(t){this.t=t;}getDuration(){return 120;}setPlaybackRate(){}isMuted(){return this.muted;}mute(){this.muted=true;}unMute(){this.muted=false;}destroy(){this.rec.destroyed=true;this.frame.remove();}
  }};});
  await page.goto('http://127.0.0.1:4191/');await page.locator('.daily-goal').waitFor({timeout:20000});
  await page.locator('.bottom-tab').getByRole('button',{name:ui==='ja'?'学習':'Study',exact:true}).click();
  await page.locator('.study-choice--immersion').click();await page.locator('.immersion-screen').waitFor();
  // A fresh entertainment catalogue may deliberately be empty while clips are
  // verified. Exercise the real empty experience and saved legacy references.
  if(await page.locator('.immersion-empty').count()){
   const settings=page.locator('.immersion-preferences-dialog');await settings.waitFor({state:'visible'});
   const topic=target==='ja'?'Anime':'VTubers';
   await settings.locator('.immersion-interest-options button').filter({hasText:target==='ja'?'Anime':'VTuber'}).click();
   assert.match(await settings.locator('.immersion-selection-count').innerText(),/0/);
   await settings.locator('.immersion-preferences-actions .btn-primary').click();
   assert.equal(await page.locator('.immersion-slide').count(),0);
   assert.equal(await page.locator('.immersion-preferences-button').first().getAttribute('aria-pressed'),'true');
   const key='sumitomo.immersion.preferences.v1:'+owner+':'+native+':'+target;
   assert.deepEqual(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).interests,key),[topic]);
   await page.locator('.immersion-nav button').nth(1).click();assert.equal(await page.locator('.immersion-slide').count(),0);
   assert.equal(externalRequests,0);
   // A saved card can still open its archived source, but that video never
   // leaks into discovery or a subsequent explicit category filter.
   const clipId=target==='ja'?'ja-introductions':'en-john-intro';
   const clips=[...require('../src/content/immersionMore.json'),...require('../src/content/immersionPractice.json')];
   const legacy=clips.find(c=>c.id===clipId);assert(legacy,clipId);
   cards.push({id:'archived-fixture',user_id:owner,source_lang:target,front:target==='ja'?'はじめまして':'Hello',back:JSON.stringify({en:'Hello',ja:'はじめまして'}),en:'Hello',ja:'はじめまして',tags:['immersion'],notes:`Immersion clip: ${clipId} @ ${legacy.startMs}`,created_at:new Date().toISOString()});
   await page.locator('.bottom-tab').getByRole('button',{name:ui==='ja'?'マイカード':'My Cards',exact:true}).click();
   await page.locator('.immersion-card-replay').first().click();await page.locator('.immersion-start-gate button').click();
   await page.locator('video.immersion-video').waitFor();await page.waitForFunction(()=>document.querySelector('video')?.currentTime>.15);
   assert.equal(await page.locator('.immersion-slide').count(),1);
   assert.equal(await page.locator('.immersion-slide').getAttribute('data-clip-id'),clipId);
   await page.locator('.immersion-preferences-button').first().click();await settings.waitFor({state:'visible'});await settings.locator('.immersion-preferences-actions .btn-primary').click();
   assert.equal(await page.locator('.immersion-slide').count(),0);
   await page.locator('.immersion-nav button').nth(2).click();await page.locator('.immersion-import .immersion-levels button').nth(1).click();
   const files=page.locator('.immersion-import input[type=file]');await files.nth(0).setInputFiles('public/assets/immersion/ja-introductions.mp4');
   await files.nth(1).setInputFiles({name:'ja.srt',mimeType:'text/plain',buffer:Buffer.from('1\n00:00:00,000 --> 00:00:02,000\nはじめまして。')});
   await page.locator('.immersion-consent input').check();await page.locator('.immersion-import button[type=submit]').click();await page.locator('video.immersion-video').waitFor();
   assert.match(await page.locator('video').getAttribute('src'),/^blob:/);
   assert.equal(externalRequests,0);assert.equal(unexpected,0);assert.deepEqual(errors,[]);
   console.log('PASS',width,target,ui,'new categories, empty discovery, legacy save/replay, and personal media import');await context.close();continue;
  }
  // Entertainment-only real media set: every clip should be a new, attributed
  // native excerpt, with active captions and saved-card context. Old hobby-only
  // preferences must not strand the learner in the retired catalogue.
  const entertainment=require('../src/content/immersionEntertainment.json').filter(c=>c.language===target&&!c.archived&&!c.unavailable);
  if(entertainment.some(c=>c.reviewOnly)){
   const settings=page.locator('.immersion-preferences-dialog');await settings.waitFor({state:'visible'});
   assert.match(await settings.locator('.immersion-selection-count').innerText(),/5/);
   await settings.locator('.immersion-preferences-actions .btn-primary').click();
   assert.equal(await page.locator('.immersion-slide').count(),5);
   const activeId=()=>page.locator('.immersion-clip').evaluate(el=>el.closest('.immersion-slide').dataset.clipId);
   const first=await activeId();await page.locator('.immersion-start-gate button').click();await page.locator('.immersion-youtube iframe').waitFor();
   assert.equal(await page.locator('.immersion-review-info').count(),1);assert.equal(await page.locator('.immersion-word,.immersion-caption-controls,.immersion-toggles').count(),0);
   assert.equal(await page.locator('.immersion-youtube iframe').evaluate(el=>el.getBoundingClientRect().height>=200),true);
   const expectedSecond=await page.locator('.immersion-slide').nth(1).getAttribute('data-clip-id');
   const feed=page.locator('.immersion-feed');const box=await feed.boundingBox();const cdp=await context.newCDPSession(page);const x=Math.floor(box.x+box.width*.5),sy=Math.floor(box.y+65),ey=Math.floor(box.y+box.height-35);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:ey}]});
   for(let i=1;i<=12;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:Math.round(ey+(sy-ey)*i/12)}]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await page.waitForFunction(id=>document.querySelector('.immersion-clip')?.closest('.immersion-slide')?.dataset.clipId===id,expectedSecond,{timeout:8000});
   await page.locator('.immersion-youtube iframe').waitFor();assert.notEqual(first,await activeId());assert.equal(await page.locator('.immersion-youtube iframe').count(),1);
   const players=await page.evaluate(()=>window.__reviewPlayers);assert.equal(players[0].destroyed,true);assert.equal(players.at(-1).vars.cc_lang_pref,target);assert.equal(players.at(-1).vars.cc_load_policy,1);
   await page.locator('.immersion-preferences-button').first().click();await settings.waitFor({state:'visible'});
   const topic=target==='ja'?'Anime':'VTubers';const name=ui==='ja'?(topic==='VTubers'?'VTuber':'アニメ'):topic;
   await settings.locator('.immersion-interest-options button').filter({hasText:name}).click();await settings.locator('.immersion-preferences-actions .btn-primary').click();
   assert.equal(await page.locator('.immersion-slide').count(),entertainment.filter(c=>c.category===topic).length);
   assert.equal(externalRequests,0);assert.equal(unexpected,0);assert.equal(writes,0);assert.deepEqual(errors,[]);
   console.log('PASS',width,target,ui,'five review videos, native caption configuration, swipe lifecycle and category filter');await context.close();continue;
  }
  if(entertainment.length){
   const settings=page.locator('.immersion-preferences-dialog');await settings.waitFor({state:'visible'});
   await settings.locator('.immersion-interest-options button').filter({hasText:ui==='ja'?'アニメ':'Anime'}).click();
   assert.match(await settings.locator('.immersion-selection-count').innerText(),new RegExp(String(entertainment.length)));
   await settings.locator('.immersion-preferences-actions .btn-primary').click();
   const actualIds=await page.locator('.immersion-slide').evaluateAll(nodes=>nodes.map(x=>x.dataset.clipId));
   assert.deepEqual(actualIds.sort(),entertainment.map(c=>c.id).sort());
   const activeId=()=>page.locator('.immersion-clip').evaluate(el=>el.closest('.immersion-slide').dataset.clipId);
   const first=await activeId();await page.locator('.immersion-start-gate button').click();
   await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2&&document.querySelector('video')?.currentTime>.15);
   await page.locator('.immersion-cue.active').waitFor({timeout:8000});
   if(target==='en')await page.locator('.immersion-word.speaking').first().waitFor({timeout:8000});
   const second=await page.locator('.immersion-slide').nth(1).getAttribute('data-clip-id');
   const feed=page.locator('.immersion-feed');const box=await feed.boundingBox();const cdp=await context.newCDPSession(page);const x=Math.floor(box.x+box.width*.5),sy=Math.floor(box.y+65),ey=Math.floor(box.y+box.height-35);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:ey}]});
   for(let i=1;i<=12;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:Math.round(ey+(sy-ey)*i/12)}]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await page.waitForFunction(id=>document.querySelector('.immersion-clip')?.closest('.immersion-slide')?.dataset.clipId===id,second,{timeout:8000});
   await page.waitForFunction(()=>document.querySelector('video')?.currentTime>.15);assert.equal(await page.locator('video').count(),1);
   const known=await activeId();assert.notEqual(first,known);
   // Reapplying a category moves unwatched clips ahead of already seen ones.
   await page.locator('.immersion-preferences-button').first().click();await settings.waitFor({state:'visible'});await settings.locator('.immersion-preferences-actions .btn-primary').click();
   await page.waitForFunction(ids=>!ids.includes(document.querySelector('.immersion-clip')?.closest('.immersion-slide')?.dataset.clipId),[first,second]);
   await page.locator('.immersion-cue.active').waitFor({timeout:8000});await page.locator('.immersion-word').first().click();assert.equal(await page.locator('.immersion-word-sheet').count(),1);
   await page.locator('.immersion-word-panel textarea').fill(target==='ja'?'A test meaning':'テストの意味');await page.locator('.immersion-save-actions .btn-primary').click();await page.waitForFunction(()=>document.querySelector('.immersion-save-actions .btn-primary')?.disabled&&/Saved to My Cards|マイカードに保存しました/.test(document.querySelector('.immersion-save-actions .btn-primary')?.textContent));
   assert.equal(writes,1);assert.match(cards[0].notes,/Immersion clip:/);await page.locator('.immersion-word-header button').click();
   await page.locator('.bottom-tab').getByRole('button',{name:ui==='ja'?'マイカード':'My Cards',exact:true}).click();await page.locator('.immersion-card-replay').first().click();if(await page.locator('.immersion-start-gate button').count())await page.locator('.immersion-start-gate button').click();await page.locator('video').waitFor();await page.waitForFunction(()=>document.querySelector('video')?.readyState>=1);
   const key='sumitomo.immersion.preferences.v1:'+owner+':'+native+':'+target;
   await page.evaluate(k=>localStorage.setItem(k,JSON.stringify({seenIntro:true,interests:['Interests & hobbies'],affinity:{}})),key);await page.reload();await page.locator('.daily-goal').waitFor({timeout:20000});
   await page.locator('.bottom-tab').getByRole('button',{name:ui==='ja'?'学習':'Study',exact:true}).click();await page.locator('.study-choice--immersion').click();await page.locator('.immersion-slide').first().waitFor();assert.equal(await page.locator('.immersion-slide').count(),entertainment.length);
   assert.equal(externalRequests,0);assert.equal(unexpected,0);assert.deepEqual(errors,[]);
   await page.screenshot({path:`/tmp/entertainment-media-${width}.png`,animations:'disabled'});
   console.log('PASS',width,target,ui,entertainment.length,'new entertainment clips, old interest migration, swipe, timings, save/replay');await context.close();continue;
  }
  // First visit offers interests without loading video. Choose real available
  // local practice categories and verify Explore remains independent.
  const settings=page.locator('.immersion-preferences-dialog');
  await settings.waitFor({state:'visible'});
  await settings.locator('.immersion-interest-options button').filter({hasText:target==='ja'?'Daily life':'旅行'}).click();
  await settings.locator('.immersion-preferences-actions .btn-primary').click();
  assert.equal(await page.locator('.immersion-catalogue,.immersion-clip-row').count(),0);
  const preferenceKey='sumitomo.immersion.preferences.v1:'+owner+':'+native+':'+target;
  const preference=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),preferenceKey);
  assert.deepEqual(preference.interests,[target==='ja'?'Daily life':'Travel']);
  assert.equal(externalRequests,0);
  async function filterExplore(query='',category=''){
   if(await page.locator('.immersion-nav button').nth(1).getAttribute('aria-pressed')!=='true')await page.locator('.immersion-nav button').nth(1).click();
   await page.locator('.immersion-preferences-button').first().click();await settings.waitFor({state:'visible'});
   await settings.locator('.immersion-topic-filter select,select').first().selectOption(category);
   await settings.locator('.immersion-search input').fill(query);await settings.locator('.immersion-preferences-actions .btn-primary').click();
  }
  if(target==='en'){
   await filterExplore('Getting around');await page.waitForFunction(()=>document.querySelector('.immersion-clip')?.getAttribute('aria-label')==='道を聞く');
  }
  assert.equal(externalRequests,0);
  assert.equal(await page.locator('video.immersion-video,.immersion-youtube iframe').count(),0);assert.equal(await page.locator('.immersion-clip-heading,.immersion-clip-pager').count(),0);
  await page.locator('.immersion-start-gate button').click();
  await page.locator('video.immersion-video').waitFor();
  assert.equal(await page.locator('video').evaluate(v=>v.controls),false);assert(await page.locator('.immersion-progress-bar').count());
  await page.waitForFunction(()=>document.querySelector('video.immersion-video').currentTime>.15);
  if(target==='ja'){
   const viewport=page.locator('.immersion-feed');const first=await page.locator('.immersion-clip').getAttribute('aria-label'),box=await viewport.boundingBox();const cdp=await context.newCDPSession(page);
   // Real touch drag with snap; only one video can be mounted.
   const x=Math.floor(box.x+box.width*.5),start=Math.floor(box.y+65),end=Math.floor(box.y+box.height-35);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:end}]});
   for(let i=1;i<=12;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:Math.round(end+(start-end)*i/12)}]});}
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await page.waitForFunction(title=>document.querySelector('.immersion-clip')?.getAttribute('aria-label')!==title&&document.querySelectorAll('.immersion-slide .immersion-clip').length===1,first,{timeout:8000});
   await viewport.focus();await page.keyboard.press('PageUp');await page.waitForFunction(title=>document.querySelector('.immersion-clip')?.getAttribute('aria-label')===title,first);
   assert.equal(await page.locator('video.immersion-video').count(),1);assert.equal(await page.locator('.immersion-start-gate').count(),0);
   await page.waitForFunction(()=>document.querySelector('video.immersion-video').currentTime>.15);
   await filterExplore('自己紹介');await page.waitForFunction(()=>document.querySelector('.immersion-clip')?.getAttribute('aria-label')==='Introductions');
   await page.locator('video.immersion-video').waitFor();
   await page.locator('.immersion-caption-controls button').nth(1).click();await page.locator('.immersion-word ruby rt').first().waitFor({timeout:10000});
   assert.match(await page.locator('.immersion-word ruby rt').first().innerText(),/^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u);
   await page.locator('.immersion-caption-controls button').nth(1).click();console.log('PASS real vertical touch swipe, one mounted player, contextual kana furigana');
  }
  const bounds=await page.evaluate(()=>({feed:document.querySelector('.immersion-feed').getBoundingClientRect().bottom,nav:document.querySelector('.bottom-tab').getBoundingClientRect().top,caption:document.querySelector('.immersion-transcript').clientHeight}));assert(bounds.feed<=bounds.nav+1&&bounds.caption>30,JSON.stringify(bounds));
  await page.locator('video.immersion-video').waitFor();await page.locator('video').evaluate(async v=>{await v.play();});
  await page.waitForFunction(()=>document.querySelector('video').currentTime>0.3&&document.querySelector('video').readyState>=2);
  await page.locator('.immersion-cue.active').waitFor();
  await page.locator('video').evaluate(v=>v.pause());
  await page.screenshot({path:`/tmp/immersion-feed-${width}.png`,animations:'disabled'});
  // Actual timed subtitles, dictionary asset requests, and explicit bilingual card creation.
  if(target==='ja')await page.locator('.immersion-caption-controls button').nth(1).click();
  const word=target==='ja'?page.locator('.immersion-word').filter({hasText:'日本'}).first():page.locator('.immersion-word').filter({hasText:'station'}).first();
  await word.scrollIntoViewIfNeeded();await word.click();assert(await page.locator('dialog.immersion-word-sheet').evaluate(d=>d.open));if(await page.locator('.immersion-context-gloss').count()){await page.locator('.immersion-word-panel').getByRole('button',{name:ui==='ja'?'辞書のほかの意味':'More dictionary meanings'}).click();}await page.locator('.immersion-definition').first().waitFor({timeout:12000});await page.locator('.immersion-definition').first().click();
  await page.screenshot({path:`/tmp/immersion-dictionary-${width}.png`,animations:'disabled'});
  await page.locator('.immersion-word-panel textarea').fill(target==='ja'?'Japan':'駅');await page.locator('.immersion-save-actions .btn-primary').click();
  await page.waitForFunction(()=>document.querySelector('.immersion-save-actions .btn-primary')?.disabled&&/Saved to My Cards|マイカードに保存しました/.test(document.querySelector('.immersion-save-actions .btn-primary')?.textContent));
  assert.equal(writes,1);assert.equal(cards[0].source_lang,target);assert.equal(cards[0].tags[0],'immersion');assert.match(cards[0].notes,/Immersion clip:/);assert.match(cards[0].notes,/Context:/);
  await page.locator('.immersion-word-header button').click();
  await page.locator('.bottom-tab').getByRole('button',{name:ui==='ja'?'マイカード':'My Cards',exact:true}).click();
  await page.locator('.immersion-card-replay').first().click();if(await page.locator('.immersion-start-gate button').count())await page.locator('.immersion-start-gate button').click();await page.locator('video.immersion-video').waitFor();
  await page.waitForFunction(()=>document.querySelector('video').readyState>=1);
  // Explore search and absence of horizontal overflow on the smallest viewport.
  await filterExplore(target==='ja'?'日本':'station');assert(await page.locator('.immersion-slide').count()>0);
  assert.equal(await page.locator('.immersion-catalogue,.immersion-clip-row').count(),0);
  await page.screenshot({path:`/tmp/immersion-explore-${width}.png`,animations:'disabled'});
  await filterExplore('',target==='ja'?'Anime':'Travel');assert(await page.locator('.immersion-slide').count()>0);
  assert.equal(await page.locator('.immersion-nav button').nth(1).getAttribute('aria-pressed'),'true');
  const layout=await page.evaluate(()=>({body:document.body.scrollWidth,viewport:innerWidth,screen:document.querySelector('.immersion-screen').scrollWidth,client:document.querySelector('.immersion-screen').clientWidth}));assert(layout.body<=layout.viewport+1,JSON.stringify(layout));assert(layout.screen<=layout.client+1,JSON.stringify(layout));
  if(target==='en'){
   await filterExplore('','People & conversation');
   await page.waitForFunction(()=>document.querySelector('.immersion-clip')?.getAttribute('aria-label')==='家族で話す3つの言語');await page.waitForTimeout(250);
   if(await page.locator('.immersion-start-gate button').count())await page.locator('.immersion-start-gate button').click();
   await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2&&document.querySelector('video')?.currentTime>.15);
   assert.match(await page.locator('video').getAttribute('src'),/en-john-intro.mp4/);
   assert.equal(await page.locator('.immersion-progress-bar').getAttribute('max'),'10047');await page.locator('.immersion-word.speaking').first().waitFor({timeout:4000});
   await page.locator('video').evaluate(v=>v.pause());await page.screenshot({path:'/tmp/immersion-authentic-320.png',animations:'disabled'});
   assert.match(await page.locator('.immersion-relative-time').innerText(),/00:10/);
   console.log('PASS actual authored excerpt, physical duration and relative timeline');
   const feed=page.locator('.immersion-feed');const nextId=await feed.locator('.immersion-slide').nth(1).getAttribute('data-clip-id');
   const next=require('../src/content/immersionMore.json').find(item=>item.id===nextId);assert(next&&next.source.kind==='video'&&!next.source.external,'expected a local next clip, got '+nextId);await page.waitForTimeout(500);assert(localRequests.has(next.source.url),'the next native excerpt was not prefetched: '+next.source.url);
   await feed.focus();await page.keyboard.press('PageDown');await page.waitForFunction(id=>document.querySelector('.immersion-clip')?.closest('.immersion-slide')?.dataset.clipId===id,nextId,{timeout:8000});
   await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2&&document.querySelector('video')?.currentTime>.15);
   assert.match(await page.locator('video').getAttribute('src'),/^blob:/);assert.equal(await page.locator('video').count(),1);
   console.log('PASS preloaded next short clip plays from memory, previous player removed');
   await filterExplore('Different personalities');
   await page.waitForFunction(()=>document.querySelector('.immersion-clip')?.getAttribute('aria-label')==='人それぞれの性格');await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2&&document.querySelector('video')?.currentTime>.15);
   await page.locator('.immersion-word.speaking').first().waitFor({timeout:4000});
   await page.locator('video').evaluate(v=>v.pause());await page.screenshot({path:'/tmp/immersion-speaking-320.png',animations:'disabled'});
   console.log('PASS Green Tea native presenter clip and speech-aligned word highlighting');
  }
  if(width===393){
   await page.locator('.immersion-nav button').nth(2).click();await page.locator('.immersion-import .immersion-levels button').nth(1).click();
   const files=page.locator('.immersion-import input[type=file]');await files.nth(0).setInputFiles('public/assets/immersion/ja-introductions.mp4');
   await files.nth(1).setInputFiles({name:'ja.srt',mimeType:'text/plain',buffer:Buffer.from('1\n00:00:00,000 --> 00:00:02,000\nはじめまして。')});
   await files.nth(2).setInputFiles({name:'en.vtt',mimeType:'text/vtt',buffer:Buffer.from('WEBVTT\n\n00:00.000 --> 00:02.000\nNice to meet you.')});
   await page.locator('.immersion-consent input').check();await page.locator('.immersion-import button[type=submit]').click();if(await page.locator('.immersion-start-gate button').count())await page.locator('.immersion-start-gate button').click();await page.locator('video.immersion-video').waitFor();
   assert.match(await page.locator('video').getAttribute('src'),/^blob:/);await page.locator('video').evaluate(async v=>await v.play());await page.waitForFunction(()=>document.querySelector('video').currentTime>.2);assert.match(await page.locator('.immersion-transcript').innerText(),/Nice to meet you/);
   console.log('PASS local authorized SRT and VTT import, no external request');
  }
  assert.equal(unexpected,0);assert.deepEqual(errors,[]);
  const updated=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),preferenceKey);
  assert.deepEqual(updated.interests,preference.interests);assert(Object.values(updated.affinity).some(score=>score>0),'a successful save should inform local recommendations');

  console.log('PASS',width,target,ui,'real local video, timed cues, dictionary save, context replay, explore, layout');await context.close();
 }
 await browser.close();
})().catch(err=>{console.error(err.stack||err);process.exit(1)});
