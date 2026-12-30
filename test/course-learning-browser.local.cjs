// Real production frontend with fictional authentication and intercepted backend.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--mute-audio']});
 const app=process.env.APP_URL||'http://127.0.0.1:4199/';
 const meanings={appointment:'予約',schedule:'予定表',available:'利用できる・空いている',confirm:'確認する',postpone:'延期する',deadline:'締め切り',arrange:'手配する',cancel:'取り消す',attend:'出席する',reschedule:'日程を変更する'};
 for(const viewport of [{width:393,height:844},{width:320,height:568},{width:1440,height:900}]){
  const owner='course-fixture-'+viewport.width,ctx=await browser.newContext({viewport,serviceWorkers:'block'}),page=await ctx.newPage();
  const errors=[],network=[],cards=[{id:'sample1',source_lang:'ja',front:'猫',back:JSON.stringify({en:'cat',ja:'猫'}),ja:'猫',en:'cat',source_text:'猫',created_at:new Date().toISOString()}];
  page.setDefaultTimeout(10000);page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',async r=>{
    const url=new URL(r.request().url()),method=r.request().method();
    if(url.origin===new URL(app).origin)return r.continue();
    if(url.hostname!=='kotolift.onrender.com')return r.abort();
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
    if(method==='OPTIONS')return r.fulfill({status:204,headers});
    network.push({path:url.pathname,method});
    if(url.pathname==='/api/study/sync')return r.fulfill({status:200,headers,json:{userId:owner,legacyStatus:'none',states:[],preferences:[{key:'nativeLang',value:'ja',updatedAt:1},{key:'secondaryLang',value:'en',updatedAt:1}],accepted:[],discarded:[],stats:{days:[],points:0},serverTime:Date.now()}});
    if(url.pathname==='/api/flashcards'&&method==='GET')return r.fulfill({status:200,headers,json:{userId:owner,flashcards:cards}});
    return r.fulfill({status:404,headers,json:{error:'fixture only'}});
  });
  await page.addInitScript(owner=>{
    localStorage.setItem('auth.token','fixture-only-never-sent');
    localStorage.setItem('auth.user',JSON.stringify({id:owner,name:'Learner'}));
    localStorage.setItem('sumitomo.interface-language.v1:'+owner,'ja');
    window.__nativeCalls=0;
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[],speak:()=>window.__nativeCalls++,cancel:()=>{}}});
  },owner);
  const nav=()=>page.locator(viewport.width<769?'.bottom-tab':'.sidebar-nav-minimal');
  const screenshot=async(part)=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:`/tmp/sumi-course-${part}-${viewport.width}.png`,animations:'disabled'});};
  await page.goto(app);
  await page.locator('.daily-goal').waitFor();
  await page.getByText('日常英会話',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('.goal-ring')?.textContent==='0/10');
  await screenshot('home');
  await nav().getByRole('button',{name:'学習',exact:true}).click();
  await page.getByRole('heading',{name:'コース',exact:true}).waitFor();
  await screenshot('library');
  await page.getByRole('button',{name:'単語',exact:true}).click();
  assert.equal(await page.locator('.course-list-card').count(),1);
  await page.getByRole('button',{name:'TOEIC対策の単語',exact:true}).click();
  await page.getByRole('heading',{name:'TOEIC対策の単語',exact:true}).waitFor();
  await page.getByRole('button',{name:'レッスンを始める',exact:true}).first().click();
  await page.getByRole('heading',{name:'appointment',exact:true}).waitFor();
  await page.getByRole('button',{name:'音声を聞く',exact:true}).click();
  await page.waitForFunction(()=>{const a=document.querySelector('.course-word-audio audio');return a&&Number.isFinite(a.duration)&&a.duration>0&&a.currentTime>0});
  assert.equal(await page.evaluate(()=>window.__nativeCalls),0);
  await page.getByRole('button',{name:'面接',exact:true}).click();
  await screenshot('incorrect');
  assert(await page.locator('.course-answer.correct').getByText('予約',{exact:true}).isVisible());
  await page.getByRole('button',{name:'次の問題'}).click();
  for(let i=1;i<10;i++){
    const word=await page.locator('.course-word-row h2').textContent();
    assert(meanings[word]);
    await page.getByRole('button',{name:meanings[word],exact:true}).click();
    await page.getByRole('button',{name:i===9?'学習を終える':'次の問題',exact:true}).click();
  }
  await page.getByText('9/10',{exact:true}).waitFor();
  await page.getByRole('button',{name:'間違いを復習',exact:true}).click();
  await page.getByRole('button',{name:'予約',exact:true}).click();
  await screenshot('correct');
  await page.getByRole('button',{name:'学習を終える',exact:true}).click();
  await nav().getByRole('button',{name:'ホーム',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.goal-ring')?.textContent==='10/10');
  await page.getByText('今日の目標達成！',{exact:true}).waitFor();
  await nav().getByRole('button',{name:'学習',exact:true}).click();
  await page.getByText('10/200語 最新の回答が正解',{exact:true}).waitFor();
  await page.getByRole('button',{name:'英文リーディング・文法',exact:true}).click();
  await page.getByRole('button',{name:'レッスンを始める',exact:true}).first().click();
  await page.getByRole('heading',{name:'Why will the library close early on Friday?'}).waitFor();
  await screenshot('reading');
  const answers=['A staff meeting','In a box near the entrance','Saturday at 11 a.m.'];
  for(let i=0;i<answers.length;i++){await page.getByRole('button',{name:answers[i],exact:true}).click();await page.getByRole('button',{name:i===2?'学習を終える':'次の問題',exact:true}).click();}
  await page.getByText('3/3',{exact:true}).waitFor();
  await page.reload();await page.waitForFunction(()=>document.querySelector('.goal-ring')?.textContent==='13/10');
  await nav().getByRole('button',{name:'学習',exact:true}).click();
  await page.getByText('1/36 レッスン 最新の回答が全問正解',{exact:true}).waitFor();
  await screenshot('library-progress');
  await page.getByRole('button',{name:'TOEIC対策の単語',exact:true}).click();
  const travel=page.locator('.course-lesson-card').filter({has:page.getByRole('heading',{name:'旅行・交通',exact:true})});
  await travel.getByRole('button',{name:'レッスンを始める',exact:true}).click();
  await page.getByRole('heading',{name:'departure',exact:true}).waitFor();
  await page.getByRole('button',{name:'音声を聞く',exact:true}).click();
  await page.waitForFunction(()=>{const a=document.querySelector('.course-word-audio audio');return a&&a.src.endsWith('work-departure.mp3')&&a.duration>0&&a.currentTime>0});
  assert.equal(await page.evaluate(()=>window.__nativeCalls),0);
  await nav().getByRole('button',{name:'学習',exact:true}).click();
  await page.getByRole('button',{name:'英文リーディング・文法',exact:true}).click();
  await page.getByRole('button',{name:'文法',exact:true}).click();
  assert.equal(await page.locator('article.course-lesson-card').count(),22);
  await page.getByRole('button',{name:'レッスンを始める',exact:true}).first().click();
  await page.getByRole('heading',{name:'Nora ___ the report yesterday.',exact:true}).waitFor();
  await screenshot('grammar');
  const grammarAnswers=['finishes','have worked','were waiting','is opening'];
  for(let i=0;i<grammarAnswers.length;i++){await page.getByRole('button',{name:grammarAnswers[i],exact:true}).click();if(!i)await screenshot('grammar-feedback');await page.getByRole('button',{name:i===3?'学習を終える':'次の問題'}).click();}
  await page.getByText('3/4',{exact:true}).waitFor();
  await page.getByRole('button',{name:'間違いを復習',exact:true}).click();
  await page.getByRole('button',{name:'finished',exact:true}).click();
  await page.getByRole('button',{name:'学習を終える'}).click();
  await nav().getByRole('button',{name:'ホーム',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.goal-ring')?.textContent==='17/10');
  await nav().getByRole('button',{name:'学習',exact:true}).click();
  await page.getByRole('button',{name:'英文リーディング・文法',exact:true}).click();
  await page.getByRole('button',{name:'文法',exact:true}).click();
  const either=page.locator('.course-lesson-card').filter({has:page.getByRole('heading',{name:'both・either・neither の使い分け',exact:true})});
  await either.getByRole('button',{name:'レッスンを始める',exact:true}).click();
  await page.getByText('文法の解説（日本語）',{exact:true}).waitFor();
  assert(await page.locator('.grammar-explanation p').isVisible());
  await screenshot('grammar-explainer');
  for(const [i,value] of ['Either','Neither','Me neither'].entries()){await page.getByRole('button',{name:value,exact:true}).click();await page.getByRole('button',{name:i===2?'学習を終える':'次の問題',exact:true}).click();}
  await page.getByText('3/3',{exact:true}).waitFor();
  await nav().getByRole('button',{name:'ホーム',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('.goal-ring')?.textContent==='20/10');

  assert(!network.some(r=>/\/api\/(tts|explain)/.test(r.path)||r.path==='/api/flashcards'&&r.method!=='GET'));
  assert.deepEqual(errors,[]);
  console.log(`${viewport.width}x${viewport.height}: real account-scoped goal, filters and original course progress; genuine public MP3 playback; correct/wrong feedback; retry and reading explanations; no TTS, no card writes, no horizontal overflow`);
  await ctx.close();
 }
 await browser.close();
})().catch(err=>{console.error(err);process.exit(1)});
