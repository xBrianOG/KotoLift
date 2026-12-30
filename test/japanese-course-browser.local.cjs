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
  page.setDefaultTimeout(10000);page.on('pageerror',err=>{errors.push(err.message);console.log(err.stack)});
  await page.route('**/*',async r=>{
    const url=new URL(r.request().url()),method=r.request().method();
    if(url.origin===new URL(app).origin)return r.continue();
    if(url.hostname!=='kotolift.onrender.com')return r.abort();
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
    if(method==='OPTIONS')return r.fulfill({status:204,headers});
    network.push({path:url.pathname,method});
    if(url.pathname==='/api/study/sync')return r.fulfill({status:200,headers,json:{userId:owner,legacyStatus:'none',states:[],preferences:[{key:'nativeLang',value:'en',updatedAt:1},{key:'secondaryLang',value:'ja',updatedAt:1}],accepted:[],discarded:[],stats:{days:[],points:0},serverTime:Date.now()}});
    if(url.pathname==='/api/flashcards'&&method==='GET')return r.fulfill({status:200,headers,json:{userId:owner,flashcards:cards}});
    return r.fulfill({status:404,headers,json:{error:'fixture only'}});
  });
  await page.addInitScript(owner=>{
    localStorage.setItem('auth.token','fixture-only-never-sent');
    localStorage.setItem('auth.user',JSON.stringify({id:owner,name:'Learner'}));
    if(!localStorage.getItem('sumitomo.interface-language.v1:'+owner))localStorage.setItem('sumitomo.interface-language.v1:'+owner,'en');
    window.__nativeCalls=0;
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[],speak:()=>window.__nativeCalls++,cancel:()=>{}}});
  },owner);
  const nav=()=>page.locator(viewport.width<769?'.bottom-tab':'.sidebar-nav-minimal');
  const screenshot=async(part)=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:`/tmp/sumi-course-${part}-${viewport.width}.png`,animations:'disabled'});};
  await page.goto(app);
  await page.locator('.daily-goal').waitFor();
  await nav().getByRole('button',{name:'Study',exact:true}).click();
  await page.locator('.course-list-card').getByText('Japanese foundations',{exact:true}).click();
  await page.getByRole('heading',{name:'Japanese foundations',exact:true}).waitFor();await screenshot('japanese-overview');
  await page.getByRole('button',{name:'N4',exact:true}).click();await page.getByRole('heading',{name:'Skills and work'}).waitFor();
  await page.getByRole('button',{name:'N5',exact:true}).click();
  await page.getByRole('button',{name:'Study kana'}).first().click();await page.getByRole('heading',{name:'Hiragana'}).waitFor();
  await page.getByRole('button',{name:'Hear あ',exact:true}).click();await page.waitForFunction(()=>Array.from(document.querySelectorAll('audio')).some(a=>!a.paused&&a.duration>0));await screenshot('japanese-kana');
  await page.getByRole('button',{name:'Hear い',exact:true}).click();await page.waitForFunction(()=>Array.from(document.querySelectorAll('audio')).filter(a=>!a.paused).length===1);
  await page.getByRole('button',{name:'Practise row'}).first().click();
  await page.getByRole('button',{name:'a',exact:true}).click();
  await page.getByRole('button',{name:'Next question'}).click();
  await page.getByRole('button',{name:'Back to lesson'}).click();await page.getByRole('button',{name:'Back to lessons'}).click();
  await page.getByRole('button',{name:'Start lesson'}).first().click();await page.getByRole('heading',{name:'Introduce yourself'}).waitFor();await screenshot('japanese-teaching');
  const listen=page.getByRole('button',{name:'Listen',exact:true});
  await listen.first().click();
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('audio')).some(a=>!a.paused&&a.currentTime>0&&a.duration>0));
  await listen.first().click();
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('audio')).filter(a=>!a.paused).length===1);
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('audio')).every(a=>a.paused));
  await page.getByRole('button',{name:'Start practice'}).click();
  for(const answer of ['student','company employee','teacher','name','friend']){
    await page.getByRole('button',{name:answer,exact:true}).click();await page.getByRole('button',{name:'Next question'}).click();
  }
  if(viewport.width===393){
    await page.getByRole('button',{name:'Listen',exact:true}).click();
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('audio')).some(a=>a.duration>0&&!a.paused));
    await page.getByRole('button',{name:'I am a student.',exact:true}).click();
  }else{
    await page.getByRole('button',{name:'Read instead'}).click();await page.getByRole('button',{name:'I am a student.',exact:true}).click();
    await page.getByText('Reading fallback: no listening completion recorded.').waitFor();
  }
  await page.getByRole('button',{name:'Next question'}).click();
  await screenshot('japanese-recall');
  for(const answer of ['わたしはがくせいです','あのひとはせんせいです','ミナさんはがくせいですか']){
     await page.locator('input').fill(answer);await page.getByRole('button',{name:'Check answer'}).click();await page.getByRole('button',{name:'Next question'}).click();
  }
  await page.getByRole('button',{name:'Company employee',exact:true}).click();await page.getByRole('button',{name:'Finish practice'}).click();
  await page.getByText('10/10',{exact:true}).waitFor();
  const evidence=await page.evaluate(owner=>JSON.parse(localStorage.getItem('sumitomo-course-progress:v1:'+owner+':en-ja:japanese-foundations')),owner);
  assert.equal(evidence['jp-1-recall'].correct,true);if(viewport.width===393)assert.equal(evidence['jp-1-listen'].correct,true);else assert.equal(evidence['jp-1-listen'],undefined);
  await page.reload();await nav().getByRole('button',{name:'Study',exact:true}).click();await page.getByText(viewport.width===393?'1/25 lessons completed':'0/25 lessons completed',{exact:true}).waitFor();
  if(viewport.width>=769){await page.evaluate(owner=>localStorage.setItem('sumitomo.interface-language.v1:'+owner,'ja'),owner);await page.reload();await nav().getByRole('button',{name:'学習',exact:true}).click();}else await page.getByRole('button',{name:'Switch to Japanese'}).click();
  await page.locator('.course-list-card').getByText('日本語の基礎',{exact:true}).click();
  await page.getByRole('heading',{name:'日本語の基礎'}).waitFor();
  await page.getByRole('button',{name:'かなを学ぶ'}).first().click();
  await page.getByRole('button',{name:'この行を練習'}).first().click();
  await page.getByRole('button',{name:'a',exact:true}).click();
  await page.getByText('正解！',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.__nativeCalls),0);assert.deepEqual(errors,[]);
  console.log(viewport.width+' Japanese course exercise, kana, recall, progress, no device speech');await ctx.close();
 }
 await browser.close();
})().catch(err=>{console.error(err);process.exit(1)});
