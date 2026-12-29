// Real browser flow with synthetic accounts, intercepted API and simulated Google callback.
// No real sign-in, provider request or card data.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async()=>{
  const lambda=process.env.CHROMIUM_MODULE?require(process.env.CHROMIUM_MODULE):null;
  const browser=await chromium.launch({executablePath:lambda?await lambda.default.executablePath():process.env.CHROMIUM_PATH||'/tmp/chromium',headless:true,args:lambda?lambda.default.args:['--no-sandbox']});
  const app=process.env.APP_URL||'http://127.0.0.1:4188/';
  const production='https://sumi.sumidev.com/';
  const guestKey='sumitomo.chat-card-draft.v1';
  const enc=value=>encodeURIComponent(value).replace(/[!'()*]/g,char=>'%'+char.charCodeAt(0).toString(16).toUpperCase());
  const hash=fields=>'#save-card?'+Object.entries(fields).map(([k,v])=>k+'='+enc(v)).join('&');
  const firstHash=hash({ja:'こんにちは！',en:'Hello & welcome',es:'Hola',notes:'Fixture draft note: & # % +\nOriginal explanation',tags:'greeting,daily'});
  const secondHash=hash({front:'es',ja:'猫',en:'Cat',es:'Gato',notes:'Second draft',tags:'animals'});
  const thirdHash=hash({front:'en',ja:'犬',en:'Dog',notes:'Third draft'});
  const accounts={alice:{id:'alice',name:'Alice Fixture',email:'alice@example.invalid'},bob:{id:'bob',name:'Bob Fixture',email:'bob@example.invalid'}};

  async function fixture(viewport, initialOwner=null){
    const context=await browser.newContext({viewport,serviceWorkers:'block'});
    const page=await context.newPage();page.setDefaultTimeout(12000);
    const rows={alice:[],bob:[]},writes=[],requests=[],errors=[],verified=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url()),method=req.method();
      if(url.origin===new URL(app).origin){requests.push({path:url.pathname,url:req.url(),body:null});return route.continue();}
      if(url.hostname!=='kotolift.onrender.com')return route.abort();
      const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
      if(method==='OPTIONS')return route.fulfill({status:204,headers});
      const body=method==='POST'?req.postDataJSON():null;
      requests.push({path:url.pathname,url:req.url(),body});
      const reply=(json,status=200)=>route.fulfill({status,headers,json});
      const token=req.headers().authorization||'';
      const owner=token.endsWith('bob-token')?'bob':'alice';
      if(url.pathname==='/api/health')return reply({status:'ok'});
      if(url.pathname==='/api/auth/login') {
        assert.equal(body.email,'alice@example.invalid');return reply({token:'alice-token',user:accounts.alice});
      }
      if(url.pathname==='/api/auth/google/verify'){
        assert.equal(token,'Bearer google-fixture-token');verified.push(true);return reply({user:accounts.alice});
      }
      if(url.pathname==='/api/study/sync')return reply({userId:owner,legacyStatus:'none',states:[],preferences:[{key:'nativeLang',value:'en',updatedAt:1},{key:'secondaryLang',value:'ja',updatedAt:1}],accepted:(body.events||[]).map(e=>e.id),discarded:[],stats:{days:[],points:0},serverTime:Date.now()});
      if(url.pathname==='/api/flashcards'){
        if(method==='POST'){
          assert.equal(body.user_id,owner);writes.push({owner,body});
          const card={...body,id:owner+'-card-'+rows[owner].length,front:body[body.source_lang],back:JSON.stringify({ja:body.ja,en:body.en,es:body.es}),created_at:new Date().toISOString()};
          rows[owner].push(card);return reply({flashcard:card});
        }
        return reply({userId:owner,flashcards:rows[owner]});
      }
      return reply({error:'fixture only'},404);
    });
    if(initialOwner)await page.addInitScript(({account,owner})=>{
      if(!localStorage.getItem('auth.token')){
        localStorage.setItem('auth.token',owner+'-token');localStorage.setItem('auth.user',JSON.stringify(account));
      }
    },{account:accounts[initialOwner],owner:initialOwner});
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copiedPrompt=text;}}});
    });
    return {context,page,rows,writes,requests,errors,verified};
  }

  for(const viewport of [{width:393,height:690},{width:320,height:568},{width:1440,height:900}]){
    const {context,page,rows,writes,requests,errors}=await fixture(viewport,'alice');
    const dialog=()=>page.getByRole('dialog',{name:'Review ChatGPT draft'});
    const noWrites=()=>assert.equal(writes.length,0);
    const scrubbed=async()=>assert.equal(new URL(page.url()).hash,'');
    await page.goto(app+firstHash);
    await dialog().waitFor();await scrubbed();noWrites();
    assert.equal(await dialog().locator('#chat-card-front-language').inputValue(),'ja');
    assert.equal(await dialog().locator('#chat-card-text-ja').inputValue(),'こんにちは！');
    assert.equal(await dialog().locator('#chat-card-text-en').inputValue(),'Hello & welcome');
    assert.equal(await dialog().locator('#chat-card-text-es').inputValue(),'Hola');
    assert.equal(await dialog().locator('#chat-card-notes').inputValue(),'Fixture draft note: & # % +\nOriginal explanation');
    await dialog().getByText('Alice Fixture · alice@example.invalid').waitFor();
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('sumitomo.chat-card-draft.v1')),null,'authenticated draft persisted');
    assert(!requests.some(r=>r.url.includes('save-card')||JSON.stringify(r.body).includes('Fixture draft note')),'draft sent to network before confirmation');
    await page.screenshot({path:`/tmp/sumi-chat-card-en-${viewport.width}.png`,animations:'disabled'});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await dialog().locator('#chat-card-tags').fill('__sumitomo_library_v1__favorite');
    await dialog().getByRole('button',{name:'Confirm and save card'}).click();
    await dialog().getByText('Reserved library tags cannot be entered. Use a normal tag instead.').waitFor();noWrites();
    await dialog().locator('#chat-card-tags').fill('greeting, conversation');
    await dialog().locator('#chat-card-text-en').fill('Hello and welcome!');
    await dialog().locator('#chat-card-notes').fill('Edited note with punctuation: & #');
    await dialog().getByRole('button',{name:'Confirm and save card'}).click();
    await page.getByText('ChatGPT card saved to My Cards.').waitFor();
    assert.equal(writes.length,1);assert.equal(writes[0].owner,'alice');assert.equal(writes[0].body.source_lang,'ja');
    assert.equal(writes[0].body.en,'Hello and welcome!');assert.equal(writes[0].body.notes,'Edited note with punctuation: & #');
    assert.deepEqual(writes[0].body.tags,['greeting','conversation']);
    await page.getByRole('button',{name:'View My Cards'}).click();
    await page.getByRole('heading',{name:'My Cards'}).waitFor();
    await page.getByText('こんにちは！',{exact:true}).waitFor();
    // Existing manual additions remain mounted beneath a separately reviewed draft.
    const nav=page.locator(viewport.width<769?'.bottom-tab':'.sidebar-nav-minimal');
    await nav.getByRole('button',{name:'Add Content'}).click();
    await page.getByRole('heading',{name:'Add a flashcard'}).waitFor();
    await page.locator('#card-text-ja').fill('手動入力');
    await page.locator('#card-text-en').fill('Manual unsaved phrase');
    await page.locator('#card-notes').fill('Manual unsaved notes');
    await page.getByText('Import from ChatGPT',{exact:true}).click();
    await page.getByRole('button',{name:'Copy ChatGPT prompt'}).click();
    assert((await page.evaluate(()=>window.__copiedPrompt)).includes(production+'#save-card?'));
    await page.getByRole('textbox',{name:'Or paste a card draft link'}).fill('https://evil.example/#save-card?ja=x&en=y');
    await page.getByRole('button',{name:'Review pasted draft'}).click();
    await page.getByText('This card link is invalid or too long. Ask ChatGPT for a new draft link.').waitFor();
    assert.equal(await dialog().count(),0);
    await page.getByRole('textbox',{name:'Or paste a card draft link'}).fill('[Review card]('+production+secondHash+')');
    await page.getByRole('button',{name:'Review pasted draft'}).click();
    await dialog().waitFor();
    assert.equal(await dialog().locator('#chat-card-front-language').inputValue(),'es');
    await dialog().locator('#chat-card-notes').fill('Do not overwrite this edited note');
    await page.evaluate(hash=>{location.hash=hash.slice(1)},thirdHash);
    await dialog().getByText('Another draft link arrived. Finish or discard the current draft, then reopen the new link.').waitFor();
    await scrubbed();
    assert.equal(await dialog().locator('#chat-card-notes').inputValue(),'Do not overwrite this edited note');
    assert.equal(await dialog().locator('#chat-card-text-es').inputValue(),'Gato');
    await dialog().getByRole('button',{name:'Discard draft'}).first().click();
    await dialog().waitFor({state:'detached'});
    assert.equal(await page.locator('#card-text-ja').inputValue(),'手動入力');
    assert.equal(await page.locator('#card-text-en').inputValue(),'Manual unsaved phrase');
    assert.equal(await page.locator('#card-notes').inputValue(),'Manual unsaved notes');
    assert.equal(writes.length,1);
    // Same-tab link after dismiss creates a new draft, and confirmed import still preserves manual text.
    await page.evaluate(hash=>{location.hash=hash.slice(1)},thirdHash);
    await dialog().waitFor();await scrubbed();
    await dialog().getByRole('button',{name:'Confirm and save card'}).click();
    await page.getByText('ChatGPT card saved to My Cards.').waitFor();
    assert.equal(writes.length,2);
    assert.equal(writes[1].body.source_lang,'en');
    assert.equal(await page.locator('#card-text-en').inputValue(),'Manual unsaved phrase');
    await page.getByRole('button',{name:'Dismiss',exact:true}).click();
    // Unknown/duplicate keys rejected and scrubbed even when typed in the active app.
    await page.evaluate(()=>{location.hash='save-card?ja=x&en=y&en=z&token=secret'});
    await page.getByText('This card link is invalid or too long. Ask ChatGPT for a new draft link.').waitFor();await scrubbed();
    assert.equal(await dialog().count(),0);assert.equal(writes.length,2);
    await page.getByRole('button',{name:'Dismiss',exact:true}).click();
    // A cross-tab account change invalidates the displayed draft and never submits it.
    await page.evaluate(hash=>{location.hash=hash.slice(1)},secondHash);
    await dialog().waitFor();
    await page.evaluate(account=>{
      localStorage.setItem('auth.user',JSON.stringify(account));localStorage.setItem('auth.token','bob-token');
      window.dispatchEvent(new StorageEvent('storage',{key:'auth.user'}));
    },accounts.bob);
    await dialog().waitFor({state:'detached'});
    await page.getByText('Your account changed. The imported draft was discarded. Reopen the link if you still want it.').waitFor();
    await page.getByRole('button',{name:/Add your first card/}).waitFor();
    await page.getByText('Daily Japanese',{exact:true}).waitFor(); // the new owner's settings have initialized
    assert(!await page.getByText('Alice Fixture · alice@example.invalid',{exact:true}).isVisible());
    assert.equal(writes.length,2);assert.equal(rows.bob.length,0);
    await page.getByRole('button',{name:'Dismiss',exact:true}).click();
    // New link is visibly bound to the new account but still cannot save without confirmation.
    await page.evaluate(hash=>{location.hash=hash.slice(1)},secondHash);
    await dialog().waitFor();await dialog().getByText('Bob Fixture · bob@example.invalid').waitFor();
    await dialog().getByRole('button',{name:'Discard draft'}).first().click();
    assert.equal(rows.bob.length,0);
    // Japanese instructions and paste form are equally usable.
    if(viewport.width<769) await page.getByRole('button',{name:'Switch to Japanese'}).click();
    else {
      await page.getByRole('button',{name:'Settings',exact:true}).click();
      await page.locator('#interface-language').selectOption('ja');
    }
    await nav.getByRole('button',{name:'カード追加'}).click();
    await page.getByText('ChatGPTからカードを追加',{exact:true}).click();
    await page.getByRole('button',{name:'ChatGPT用プロンプトをコピー'}).click();
    assert((await page.evaluate(()=>window.__copiedPrompt)).includes('住友勉強に追加'));
    await page.getByRole('textbox',{name:'またはカードのリンクを貼り付ける'}).fill(production+secondHash);
    await page.getByRole('button',{name:'貼り付けたカードを確認'}).click();
    const japaneseDialog=page.getByRole('dialog',{name:'ChatGPTのカードを確認'});
    await japaneseDialog.waitFor();
    await japaneseDialog.getByText('Bob Fixture · bob@example.invalid').waitFor();
    await japaneseDialog.getByRole('button',{name:'確認してカードを保存'}).waitFor();
    await page.screenshot({path:`/tmp/sumi-chat-card-ja-${viewport.width}.png`,animations:'disabled'});
    assert.equal(rows.bob.length,0);
    // A logout elsewhere also destroys an account-bound draft.
    await page.evaluate(()=>{
      localStorage.removeItem('auth.user');localStorage.removeItem('auth.token');
      window.dispatchEvent(new StorageEvent('storage',{key:'auth.token'}));
    });
    await japaneseDialog.waitFor({state:'detached'});
    assert(!await page.getByText('A ChatGPT card draft is ready. Sign in to review it; nothing has been saved.').isVisible());
    const guestSaved=await page.evaluate(key=>sessionStorage.getItem(key),guestKey);
    assert.equal(guestSaved,null);assert.deepEqual(errors,[]);
    console.log(`${viewport.width}x${viewport.height}: encoded draft, explicit edited save, reserved tag rejection, no draft leakage, manual/paste workflows, hash replacement, duplicate/foreign links rejected and scrubbed, account switch discarded.`);
    await context.close();

    const guest=await fixture(viewport);
    const g=guest.page;
    await g.goto(app+firstHash);
    await g.getByText('A ChatGPT card draft is ready. Sign in to review it; nothing has been saved.').waitFor();
    assert.equal(new URL(g.url()).hash,'');assert.equal(guest.writes.length,0);
    assert(await g.evaluate(key=>Boolean(sessionStorage.getItem(key)),guestKey));
    await g.reload();
    await g.getByText('A ChatGPT card draft is ready. Sign in to review it; nothing has been saved.').waitFor();
    await g.getByRole('button',{name:'Continue with Email'}).click();
    await g.getByRole('textbox',{name:'Email'}).fill('alice@example.invalid');
    await g.getByLabel('Password').fill('fixture-password');
    await g.getByRole('button',{name:'Sign In',exact:true}).click();
    const guestDialog=g.getByRole('dialog',{name:'Review ChatGPT draft'});
    await guestDialog.waitFor();await guestDialog.getByText('Alice Fixture · alice@example.invalid').waitFor();
    assert.equal(await guestDialog.locator('#chat-card-notes').inputValue(),'Fixture draft note: & # % +\nOriginal explanation');
    assert.equal(await g.evaluate(key=>sessionStorage.getItem(key),guestKey),null);
    assert.equal(guest.writes.length,0);
    // Japanese interface choice should apply to the unsubmitted imported dialog.
    await guestDialog.getByRole('button',{name:'Discard draft'}).first().click();
    assert.equal(guest.writes.length,0);assert.deepEqual(guest.errors,[]);
    await guest.context.close();
  }

  // State-bound callback simulation, same tab across full navigation, no Google request.
  const google=await fixture({width:320,height:568});
  const g=google.page;
  await g.goto(app+secondHash);
  await g.getByText('A ChatGPT card draft is ready. Sign in to review it; nothing has been saved.').waitFor();
  const nonce='a'.repeat(64);
  await g.evaluate(nonce=>sessionStorage.setItem('auth.google.pending.v2',JSON.stringify({nonce,bound:true,expiresAt:Date.now()+60000})),nonce);
  await g.goto('about:blank');
  await g.goto(app+'#auth_token=google-fixture-token&auth_state='+nonce);
  await g.getByRole('dialog',{name:'Review ChatGPT draft'}).waitFor();
  assert.equal(google.verified.length,1);assert.equal(new URL(g.url()).hash,'');
  assert.equal(await g.locator('#chat-card-front-language').inputValue(),'es');
  assert.equal(await g.evaluate(key=>sessionStorage.getItem(key),guestKey),null);
  assert.equal(google.writes.length,0);
  await g.getByRole('dialog',{name:'Review ChatGPT draft'}).getByRole('button',{name:'Discard draft'}).first().click();
  await google.context.close();
  console.log('Guest draft survived email reload and simulated state-bound Google callback, cleared on authentication and discard; no automatic saves.');
  await browser.close();
})().catch(err=>{console.error(err);process.exit(1);});
