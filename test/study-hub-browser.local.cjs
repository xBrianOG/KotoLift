// Real Study navigation, synthetic account and fully intercepted backend/ratings.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const lambda = process.env.CHROMIUM_MODULE ? require(process.env.CHROMIUM_MODULE) : null;
  const browser = await chromium.launch({ executablePath: lambda ? await lambda.default.executablePath() : process.env.CHROMIUM_PATH || '/tmp/chromium', headless: true, args: lambda ? lambda.default.args : ['--no-sandbox'] });
  const app = process.env.APP_URL || 'http://127.0.0.1:4187/';
  for (const viewport of [{ width: 393, height: 690 }, { width: 320, height: 568 }, { width: 1440, height: 900 }]) {
    const owner = 'study-hub-fixture';
    const ctx = await browser.newContext({ viewport, serviceWorkers: 'block' });
    const page = await ctx.newPage(); page.setDefaultTimeout(12000);
    const errors = [], external = [], events = new Map(), writes = [];
    const row = (id, ja, en) => ({ id, user_id: owner, source_lang:'ja', ja, en, es:null, front:ja, back:JSON.stringify({ja,en,es:null}), tags:[], notes:'', created_at:new Date().toISOString() });
    const rows = [row('due','猫','cat'),row('future','犬','dog')];
    const states = new Map(rows.map(c => [c.id, { cardId:c.id, promptLang:'ja', answerLang:'en', nextReviewAt:c.id==='due'?1:Date.now()+86400000*7, intervalDays:c.id==='due'?1:7, updatedAt:1, easeFactor:2.5 }]));
    page.on('pageerror', err => errors.push(err.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url()), method = route.request().method();
      if (url.origin === new URL(app).origin) return route.continue();
      if (url.hostname !== 'kotolift.onrender.com') return route.abort();
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
      if (method === 'OPTIONS') return route.fulfill({ status:204, headers });
      external.push({ path:url.pathname, method });
      const reply = json => route.fulfill({ status:200, headers, json });
      if (url.pathname === '/api/study/sync') {
        const input = route.request().postDataJSON();
        for (const event of input.events || []) {
          if (!events.has(event.id)) {
            events.set(event.id,event);
            const state = states.get(event.cardId);
            if (state && event.promptLang==='ja' && event.answerLang==='en') states.set(event.cardId,{...state,nextReviewAt:event.reviewedAt+86400000*6,intervalDays:6,updatedAt:event.reviewedAt,easeFactor:2.36});
          }
        }
        return reply({ userId:owner, legacyStatus:'none', states:[...states.values()], preferences:[{key:'nativeLang',value:'en',updatedAt:1},{key:'secondaryLang',value:'ja',updatedAt:1}], accepted:(input.events||[]).map(e=>e.id), discarded:[], stats:{days:[],points:events.size}, serverTime:Date.now() });
      }
      if (url.pathname === '/api/flashcards' && method === 'GET') return reply({ userId:owner, flashcards:rows });
      if (method !== 'GET') writes.push({ path:url.pathname, method });
      return route.fulfill({ status:404,headers,json:{error:'fixture only'} });
    });
    await page.addInitScript(owner => {
      localStorage.setItem('auth.token','fixture-only-never-sent');
      localStorage.setItem('auth.user',JSON.stringify({id:owner,name:'Learner'}));
    },owner);
    const nav = () => page.locator(viewport.width < 769 ? '.bottom-tab' : '.sidebar-nav-minimal');
    const navStudy = () => nav().getByRole('button',{name:'Study',exact:true});
    const hub = async () => await page.getByRole('heading',{name:'Study',exact:true}).waitFor();
    const free = () => page.getByRole('button',{name:'Free practice',exact:true});
    const review = () => page.getByRole('button',{name:'Review due cards',exact:true});
    const assertActive = async () => assert.equal(await navStudy().getAttribute('aria-current'),'page');
    async function fitChoices() {
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      if(viewport.width<769) {
        const bottom=await page.locator('.bottom-tab').boundingBox();
        for(const choice of [review(),free()]) {
          const box=await choice.boundingBox(); assert(box&&bottom&&box.x>=0&&box.x+box.width<=viewport.width&&box.y+box.height<=bottom.y+1,JSON.stringify({box,bottom}));
        }
      }
    }
    await page.goto(app);
    await page.getByRole('heading',{name:'Ready to learn?'}).waitFor();
    if(viewport.width<769) assert.equal(await nav().getByRole('button').count(),4,'exactly four primary tabs');
    assert.equal(await nav().getByRole('button',{name:'Review',exact:true}).count(),0);
    assert.equal(await nav().getByRole('button',{name:'Practice',exact:true}).count(),0);
    await navStudy().click(); await hub(); await assertActive(); await fitChoices();
    await page.screenshot({path:`/tmp/sumi-study-hub-en-${viewport.width}.png`,animations:'disabled'});
    await free().click();
    await page.getByRole('heading',{name:'Practice',exact:true}).waitFor();
    await page.getByText('1 / 2',{exact:true}).waitFor();
    await assertActive();
    await page.getByRole('button',{name:/Tap to reveal/}).click();
    await page.getByRole('button',{name:'Got it',exact:true}).click();
    await page.getByText('2 / 2',{exact:true}).waitFor();
    await page.getByRole('button',{name:/Tap to reveal/}).click();
    await page.getByRole('button',{name:'Missed it',exact:true}).click();
    assert.equal(events.size,0,'free practice changed SRS');
    await page.getByRole('button',{name:'Back to Study',exact:true}).click(); await hub();
    await review().click();
    await page.getByText('1 / 1',{exact:true}).waitFor();
    await page.getByText('猫',{exact:true}).waitFor();
    await assertActive();
    await page.getByRole('button',{name:'Close review'}).click(); await hub();
    await review().click();
    await page.getByRole('button',{name:'Tap to reveal',exact:true}).click();
    await page.getByRole('button',{name:'Good',exact:true}).click();
    await page.getByRole('heading',{name:'Session Complete'}).waitFor();
    await page.waitForFunction(()=>document.querySelector('.review-session')?.textContent?.includes('Session Complete'));
    for(let i=0;i<30&&events.size===0;i++) await new Promise(resolve=>setTimeout(resolve,100));
    assert.equal(events.size,1,'expected one genuine review event');
    assert.equal([...events.values()][0].cardId,'due');
    await page.getByRole('button',{name:'Back to Study',exact:true}).click(); await hub();
    await review().click();
    await page.getByText('All caught up!').waitFor();
    // The existing advanced direction-based practice remains usable and does not change SRS.
    await page.getByRole('button',{name:'Practice Mode',exact:true}).click();
    await page.getByText('1 / 2',{exact:true}).waitFor();
    for(let i=0;i<2;i++) {
      await page.getByRole('button',{name:'Tap to reveal',exact:true}).click();
      await page.getByRole('button',{name:'Good',exact:true}).click();
    }
    await page.getByRole('heading',{name:'Session Complete'}).waitFor();
    assert.equal(events.size,1,'advanced practice changed SRS');
    await page.getByRole('button',{name:'Back to Study',exact:true}).click(); await hub();
    await nav().getByRole('button',{name:'Dashboard',exact:true}).click();
    await page.getByRole('button',{name:/Start Review/}).click();
    await page.getByText('All caught up!').waitFor();
    await page.getByRole('button',{name:'Close review'}).click();
    await page.getByRole('heading',{name:'Ready to learn?'}).waitFor();
    await page.getByText('Daily Japanese',{exact:true}).click();
    await page.getByRole('heading',{name:'Daily Japanese'}).waitFor();
    await page.getByRole('button',{name:'Back to home'}).click();
    await page.getByRole('heading',{name:'Ready to learn?'}).waitFor();
    if(viewport.width<769) await page.getByRole('button',{name:'Switch to Japanese'}).click();
    else {
      await page.getByRole('button',{name:'Settings',exact:true}).click();
      await page.locator('#interface-language').selectOption('ja');
    }
    await nav().getByRole('button',{name:'学習',exact:true}).click();
    await page.getByRole('heading',{name:'学習',exact:true}).waitFor();
    await page.getByRole('button',{name:'復習する',exact:true}).waitFor();
    await page.getByRole('button',{name:'自由練習',exact:true}).waitFor();
    await page.screenshot({path:`/tmp/sumi-study-hub-ja-${viewport.width}.png`,animations:'disabled'});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    assert.deepEqual(errors,[]); assert.deepEqual(writes,[]);
    assert(!external.some(r=>/tts|explain/.test(r.path)));
    console.log(`${viewport.width}x${viewport.height}: unified navigation, both modes, exact due-only SRS event, no free/directed practice write, correct back destinations, Home review & daily intact, Japanese hub; no AI request.`);
    await ctx.close();
  }
  await browser.close();
})().catch(err=>{console.error(err);process.exit(1);});
