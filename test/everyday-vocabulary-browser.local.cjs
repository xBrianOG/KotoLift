const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
 const app=process.env.APP_URL||'http://127.0.0.1:4214/';
 const deckText=fs.readFileSync('src/content/everydayVocabularyDecks.ts','utf8');
 const block=deckText.match(/deck\('home','[^']+','[^']+',\x60([\s\S]*?)\x60\)/)[1];
 const home=Object.fromEntries(block.trim().split('\n').map(line=>line.split('|').slice(0,2)));
 const speech=JSON.parse(fs.readFileSync('src/content/englishCoursePronunciationExtraIndex.json','utf8')).en;
 for(const viewport of [{width:393,height:844},{width:320,height:568},{width:1440,height:900}]){
  const owner='decks-fixture-'+viewport.width,ctx=await browser.newContext({viewport,serviceWorkers:'block'}),page=await ctx.newPage(),errors=[],writes=[],cards=[];
  page.setDefaultTimeout(10000);page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',async r=>{
    const url=new URL(r.request().url()),method=r.request().method();
    if(url.origin===new URL(app).origin)return r.continue();
    if(url.hostname!=='kotolift.onrender.com')return r.abort();
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
    if(method==='OPTIONS')return r.fulfill({status:204,headers});
    if(url.pathname==='/api/study/sync')return r.fulfill({status:200,headers,json:{userId:owner,legacyStatus:'none',states:[],preferences:[{key:'nativeLang',value:'ja',updatedAt:1},{key:'secondaryLang',value:'en',updatedAt:1}],accepted:[],discarded:[],stats:{days:[],points:0},serverTime:Date.now()}});
    if(url.pathname==='/api/flashcards'&&method==='GET')return r.fulfill({status:200,headers,json:{userId:owner,flashcards:cards}});
    if(url.pathname==='/api/flashcards'&&method==='POST'){
      const data=r.request().postDataJSON();writes.push(data);
      const flashcard={id:'fixture-card-'+writes.length,...data,front:data.en,back:JSON.stringify({en:data.en,ja:data.ja}),created_at:new Date().toISOString()};
      cards.push(flashcard);return r.fulfill({status:200,headers,json:{flashcard}});
    }
    if(method!=='GET')writes.push({unexpected:method+' '+url.pathname});
    return r.fulfill({status:404,headers,json:{error:'fixture only'}});
  });
  await page.addInitScript(owner=>{
    localStorage.setItem('auth.token','fixture-only-never-sent');
    localStorage.setItem('auth.user',JSON.stringify({id:owner,name:'Learner'}));
    localStorage.setItem('sumitomo.interface-language.v1:'+owner,'ja');
    window.__nativeCalls=0;Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[],speak:()=>window.__nativeCalls++,cancel:()=>{}}});
  },owner);
  const nav=()=>page.locator(viewport.width<769?'.bottom-tab':'.sidebar-nav-minimal');
  const screenshot=async(part)=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:`/tmp/sumi-everyday-${part}-${viewport.width}.png`,animations:'disabled'});};
  const getDeck=(heading)=>page.locator('article.everyday-deck').filter({has:page.getByRole('heading',{name:heading,exact:true})});
  const goDecks=async()=>{await nav().getByRole('button',{name:'学習',exact:true}).click();await page.getByRole('button',{name:'単語帳',exact:true}).last().click();await page.getByRole('heading',{name:'単語帳',exact:true}).waitFor();};
  await page.goto(app);await page.locator('.daily-goal').waitFor();
  // My Cards exposes ready-made decks without changing personal cards.
  await nav().getByRole('button',{name:'マイカード',exact:true}).click();
  await page.getByRole('button',{name:'テーマ別単語帳を探す',exact:true}).click();
  await page.getByRole('heading',{name:'単語帳',exact:true}).waitFor();
  assert.equal(await page.locator('article.everyday-deck').count(),18);assert.equal(writes.length,0);
  await screenshot('catalog');
  const search=page.getByRole('textbox',{name:'テーマ・単語を検索'});await search.fill('料理');
  assert(await getDeck('料理・台所').isVisible());assert(await page.locator('article.everyday-deck').count()<18);await search.fill('');
  await getDeck('家・家事').getByRole('button',{name:'単語と解説',exact:true}).click();
  await page.getByRole('heading',{name:'tidy up',exact:true}).waitFor();
  assert(await page.getByText('使い方のポイント',{exact:true}).isVisible());
  assert(await page.getByText('I need to tidy up before our friends come over.',{exact:true}).isVisible());
  await screenshot('study');assert.equal(writes.length,0);
  await page.getByRole('button',{name:'音声を聞く',exact:true}).click();
  await page.waitForFunction(clip=>{const a=document.querySelector('audio');return a&&a.src.endsWith(clip)&&a.duration>0&&a.currentTime>0&&!a.paused;},speech['tidy up']);
  await page.evaluate(()=>{window.__oldDeckAudio=document.querySelector('audio');});
  await page.getByRole('button',{name:'次の単語',exact:true}).click();
  await page.getByRole('heading',{name:'do the laundry',exact:true}).waitFor();await page.waitForFunction(()=>window.__oldDeckAudio.paused===true);
  assert.equal(await page.locator('audio').count(),1);
  await page.getByRole('button',{name:'前の単語',exact:true}).click();
  // Saving is explicit; repeated click after reopening uses existing dedupe.
  await page.getByRole('button',{name:'＋ マイカードに保存',exact:true}).click();
  await page.getByRole('button',{name:'✓ マイカードに保存済み',exact:true}).waitFor();
  assert.equal(writes.length,1);assert.equal(writes[0].en,'tidy up');assert.equal(writes[0].ja,'片付ける');assert.equal(writes[0].source_lang,'en');assert.equal(writes[0].user_id,owner);assert(writes[0].notes.includes('tidy up は物を整理'));
  await page.getByRole('button',{name:'単語帳に戻る'}).click();await getDeck('家・家事').getByRole('button',{name:'単語と解説',exact:true}).click();
  assert(await page.getByRole('button',{name:'✓ マイカードに保存済み',exact:true}).isDisabled());
  await goDecks();await getDeck('家・家事').getByRole('button',{name:'単語と解説',exact:true}).click();
  await page.getByRole('button',{name:'＋ マイカードに保存',exact:true}).click();await page.getByRole('button',{name:'✓ マイカードに保存済み',exact:true}).waitFor();assert.equal(writes.length,1);
  await page.getByRole('button',{name:'練習を始める',exact:true}).click();await page.getByRole('heading',{name:'tidy up',exact:true}).waitFor();
  assert.equal(await page.locator('.course-answer').count(),4);await screenshot('practice');
  await page.locator('.course-answer').filter({hasNotText:'片付ける'}).first().click();await screenshot('wrong');
  await page.getByRole('button',{name:'次の問題'}).click();
  for(let i=1;i<12;i++){
   const word=await page.locator('.course-word-row h2').textContent();assert(home[word],word);
   await page.getByRole('button',{name:home[word],exact:true}).click();await page.getByRole('button',{name:i===11?'学習を終える':'次の問題'}).click();
  }
  assert.equal(await page.locator('.course-summary-score').textContent(),'11/12');
  await page.getByRole('button',{name:'間違いを復習',exact:true}).click();await page.getByRole('button',{name:'片付ける',exact:true}).click();await page.getByRole('button',{name:'学習を終える',exact:true}).click();assert.equal(await page.locator('.course-summary-score').textContent(),'1/1');
  await nav().getByRole('button',{name:'ホーム',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.goal-ring')?.textContent==='12/10');
  await goDecks();await getDeck('家・家事').getByText('12/12 正解',{exact:true}).waitFor();await screenshot('progress');
  await page.reload();await goDecks();await getDeck('家・家事').getByText('12/12 正解',{exact:true}).waitFor();
  const evidence=await page.evaluate(owner=>JSON.parse(localStorage.getItem('sumitomo-course-progress:v1:'+owner+':ja-en:everyday-vocabulary')),owner);assert.equal(Object.keys(evidence).length,12);assert.equal(evidence['ev-home-tidy-up'].correct,true);
  assert.equal(writes.length,1);assert.equal(await page.evaluate(()=>window.__nativeCalls),0);assert.deepEqual(errors,[]);
  console.log(viewport.width+' ready-made decks: My Cards browse, search, explanation, real audio & cleanup, single opt-in save + dedupe, contextual practice/targeted retry, reload progress, no speech fallback');
  await ctx.close();
 }
 await browser.close();
})().catch(err=>{console.error(err);process.exit(1)});
