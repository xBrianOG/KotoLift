const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
 const app=process.env.APP_URL||'http://127.0.0.1:4211/';
 for(const viewport of [{width:393,height:844},{width:320,height:568},{width:1440,height:900}]){
  const owner='listening-fixture-'+viewport.width,ctx=await browser.newContext({viewport,serviceWorkers:'block'}),page=await ctx.newPage(),errors=[],requests=[];
  page.setDefaultTimeout(15000);page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',async r=>{
    const url=new URL(r.request().url()),method=r.request().method();
    if(url.origin===new URL(app).origin)return r.continue();
    if(url.hostname!=='kotolift.onrender.com')return r.abort();
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
    if(method==='OPTIONS')return r.fulfill({status:204,headers});
    requests.push({path:url.pathname,method});
    if(url.pathname==='/api/study/sync')return r.fulfill({status:200,headers,json:{userId:owner,legacyStatus:'none',states:[],preferences:[{key:'nativeLang',value:'ja',updatedAt:1},{key:'secondaryLang',value:'en',updatedAt:1}],accepted:[],discarded:[],stats:{days:[],points:0},serverTime:Date.now()}});
    if(url.pathname==='/api/flashcards'&&method==='GET')return r.fulfill({status:200,headers,json:{userId:owner,flashcards:[]}});
    return r.fulfill({status:404,headers,json:{error:'fixture only'}});
  });
  await page.addInitScript(owner=>{
    localStorage.setItem('auth.token','fixture-only-never-sent');
    localStorage.setItem('auth.user',JSON.stringify({id:owner,name:'Learner'}));
    localStorage.setItem('sumitomo.interface-language.v1:'+owner,'ja');
    window.__nativeCalls=0;Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[],speak:()=>window.__nativeCalls++,cancel:()=>{}}});
  },owner);
  const nav=()=>page.locator(viewport.width<769?'.bottom-tab':'.sidebar-nav-minimal');
  const screenshot=async(part)=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:`/tmp/sumi-wave2-${part}-${viewport.width}.png`,animations:'disabled'});};
  const goStudy=async()=>{await nav().getByRole('button',{name:'学習',exact:true}).click();await page.locator('.course-list-card').getByRole('heading',{name:'英文リスニング',exact:true}).waitFor();};
  const openListening=async()=>{await page.getByRole('button',{name:'英文リスニング',exact:true}).click();await page.getByRole('heading',{name:'英文リスニング',exact:true}).waitFor();};
  const getLesson=(heading)=>page.locator('article.course-lesson-card').filter({has:page.getByRole('heading',{name:heading,exact:true})});
  const playComplete=async()=>{
    const audio=page.locator('audio');await audio.waitFor({state:'attached'});
    await page.getByRole('button',{name:'音声を聞く',exact:true}).click();
    await page.waitForFunction(()=>{const a=document.querySelector('audio');return a&&Number.isFinite(a.duration)&&a.duration>8&&a.currentTime>0&&!a.paused;});
    // Real decoder/end event (no seeking or synthetic events); accelerate only the QA clock.
    await audio.evaluate(media=>{media.playbackRate=8;});
    await page.waitForFunction(()=>document.querySelector('audio')?.ended===true,{},{timeout:20000});
  };
  await page.goto(app);await page.locator('.daily-goal').waitFor();
  await screenshot('home');
  await goStudy();assert.equal(await page.locator('button.course-list-card').count(),4);await screenshot('library');
  await page.getByRole('button',{name:'リスニング',exact:true}).click();assert.equal(await page.locator('button.course-list-card').count(),1);
  await openListening();assert.equal(await page.locator('article.course-lesson-card').count(),10);await screenshot('listening-lessons');
  await getLesson('駅のアナウンス').getByRole('button',{name:'レッスンを始める'}).click();
  assert(await page.getByRole('button',{name:'Platform four',exact:true}).isDisabled());
  assert.equal(await page.getByText('Attention, passengers.',{exact:false}).count(),0);
  await screenshot('listening-before');
  await playComplete();
  assert(await page.getByRole('button',{name:'Platform four',exact:true}).isEnabled());
  await page.getByRole('button',{name:'Platform two',exact:true}).click();await screenshot('listening-feedback');
  await page.getByRole('button',{name:'次の問題'}).click();
  await page.getByRole('button',{name:'10:20',exact:true}).click();
  await page.getByRole('button',{name:'学習を終える'}).click();
  assert.equal(await page.locator('.course-summary-score').textContent(),'1/2');
  await page.getByRole('button',{name:'間違いを復習',exact:true}).click();
  assert(await page.getByRole('button',{name:'Platform four',exact:true}).isDisabled());
  await playComplete();
  await page.getByRole('button',{name:'Platform four',exact:true}).click();await page.getByRole('button',{name:'学習を終える'}).click();
  assert.equal(await page.locator('.course-summary-score').textContent(),'1/1');
  await page.getByText('英文と日本語訳を確認',{exact:true}).click();assert(await page.getByText('Attention, passengers.',{exact:false}).isVisible());
  await goStudy();await page.getByText('1/10 レッスン 最新の回答が全問正解',{exact:true}).waitFor();
  await openListening();await getLesson('カフェからの留守電').getByRole('button',{name:'レッスンを始める'}).click();
  await page.getByRole('button',{name:'英文を読む（リスニングの成績対象外）'}).click();
  assert(await page.getByText('Hello, this is River Café.',{exact:false}).isVisible());await screenshot('reading-fallback');
  await page.getByRole('button',{name:'Three',exact:true}).click();await page.getByRole('button',{name:'次の問題'}).click();
  await page.getByRole('button',{name:'To report a food allergy',exact:true}).click();await page.getByRole('button',{name:'学習を終える'}).click();
  assert(await page.getByText('読解練習・リスニングの成績には含まれません',{exact:true}).isVisible());
  const progress=await page.evaluate(owner=>JSON.parse(localStorage.getItem('sumitomo-course-progress:v1:'+owner+':ja-en:listening')),owner);
  assert.equal(progress['listen-train-change-1'].correct,true);assert.equal(progress['listen-train-change-2'].correct,true);
  assert.equal(progress['listen-cafe-reservation-1'],undefined);assert.equal(progress['listen-cafe-reservation-2'],undefined);
  await goStudy();await page.getByText('1/10 レッスン 最新の回答が全問正解',{exact:true}).waitFor();
  await nav().getByRole('button',{name:'ホーム',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.goal-ring')?.textContent==='4/10');
  await page.reload();await goStudy();await page.getByText('1/10 レッスン 最新の回答が全問正解',{exact:true}).waitFor();
  // Check a second-wave word through the live audio element.
  await page.getByRole('button',{name:'TOEIC対策の単語',exact:true}).click();
  await getLesson('宿泊・旅行サービス').getByRole('button',{name:'レッスンを始める'}).click();
  await page.getByRole('heading',{name:'reservation',exact:true}).waitFor();await page.getByRole('button',{name:'音声を聞く',exact:true}).click();
  await page.waitForFunction(()=>{const a=document.querySelector('audio');return a&&a.src.endsWith('work-reservation.mp3')&&a.duration>0&&a.currentTime>0;});
  assert.equal(await page.evaluate(()=>window.__nativeCalls),0);assert(!requests.some(r=>/\/api\/(tts|explain)/.test(r.path)||r.path==='/api/flashcards'&&r.method!=='GET'));assert.deepEqual(errors,[]);
  console.log(viewport.width+' real listening playback gate, full completion, retry, transcript reading-only evidence, daily activity, second-wave MP3, no robotic fallback');
  await ctx.close();
 }
 await browser.close();
})().catch(err=>{console.error(err);process.exit(1)});
