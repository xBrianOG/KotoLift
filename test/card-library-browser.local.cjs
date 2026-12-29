// Real UI, fictional accounts and intercepted backend: no live user data or paid service.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const lambda = process.env.CHROMIUM_MODULE ? require(process.env.CHROMIUM_MODULE) : null;
  const browser = await chromium.launch({ executablePath: lambda ? await lambda.default.executablePath() : process.env.CHROMIUM_PATH || '/tmp/chromium', headless: true, args: lambda ? lambda.default.args : ['--no-sandbox'] });
  const app = process.env.APP_URL || 'http://127.0.0.1:4186/';
  const favorite = '__sumitomo_library_v1__favorite', deck = '__sumitomo_library_v1__deck:Travel%20study';
  for (const viewport of [{ width: 393, height: 690 }, { width: 320, height: 568 }, { width: 1440, height: 900 }]) {
    const owner = 'library-fixture';
    const ctx = await browser.newContext({ viewport, serviceWorkers: 'block' });
    const page = await ctx.newPage(); page.setDefaultTimeout(12000);
    const errors = [], writes = [], external = [], syncBodies = [];
    let failB = false;
    const row = (id, source_lang, ja, en, es, tags, category) => ({ id, user_id: owner, source_lang, ja, en, es, front: {ja,en,es}[source_lang], back: JSON.stringify({ja,en,es}), tags, category, notes: 'Original notes', created_at: new Date().toISOString() });
    const rows = new Map([
      ['a', row('a', 'ja', '猫', 'cat', 'gato', ['animals', 'favorite'], 'original category')],
      ['b', row('b', 'en', '明日旅行する', 'Travel tomorrow', 'Viajar mañana', ['travel'], 'travel')],
      ['c', row('c', 'es', 'こんにちは', 'Hello', 'Hola', ['greeting'], 'greeting')],
    ]);
    const reviews = [
      {cardId:'a',promptLang:'ja',answerLang:'en',nextReviewAt:100,intervalDays:0,updatedAt:0,easeFactor:2.5},
      {cardId:'b',promptLang:'en',answerLang:'ja',nextReviewAt:1000,intervalDays:0,updatedAt:100,easeFactor:2},
      {cardId:'c',promptLang:'es',answerLang:'ja',nextReviewAt:9999999999999,intervalDays:6,updatedAt:100,easeFactor:2.5}
    ];
    page.on('pageerror', err => errors.push(err.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url()), method = route.request().method();
      if (url.origin === new URL(app).origin) return route.continue();
      if (url.hostname !== 'kotolift.onrender.com') return route.abort();
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS' };
      if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
      external.push({ path: url.pathname, method });
      const reply = (json, status = 200) => route.fulfill({ status, headers, json });
      if (url.pathname === '/api/study/sync') {
        syncBodies.push(route.request().postDataJSON());
        return reply({ userId: owner, legacyStatus: 'none', states: reviews, preferences: [{key:'nativeLang',value:'en',updatedAt:1},{key:'secondaryLang',value:'ja',updatedAt:1}], accepted: [], discarded: [], stats: { days: [], points: 0 }, serverTime: Date.now() });
      }
      if (url.pathname === '/api/flashcards' && method === 'GET') return reply({ userId: owner, flashcards: [...rows.values()] });
      if (url.pathname.startsWith('/api/flashcards/')) {
        const id = decodeURIComponent(url.pathname.split('/').at(-1)), current = rows.get(id);
        if (!current) return reply({ error: 'Card not found' }, 404);
        if (method === 'GET') return reply({ flashcard: current });
        if (method === 'PUT') {
          const body = route.request().postDataJSON();
          writes.push({ id, body });
          assert.equal(body.user_id, owner);
          if (failB && id === 'b') return reply({ error: 'Fixture write failure' }, 500);
          rows.set(id, { ...current, ...body });
          return reply({ flashcard: rows.get(id) });
        }
        throw new Error('Unexpected non-reversible card mutation');
      }
      return reply({ error: 'fixture only' }, 404);
    });
    await page.addInitScript(owner => {
      localStorage.setItem('auth.token','fixture-only-never-sent'); localStorage.setItem('auth.user',JSON.stringify({id:owner,name:'Learner'}));
    }, owner);
    const noOverflow = async label => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, label + ' has horizontal overflow');
    const view = (name) => page.getByRole('group', {name:'Library views'}).getByRole('button', {name:new RegExp('^'+name)});
    const cardRow = source => page.locator('.library-card-row').filter({ has: page.getByText(source, {exact:true}) });
    const clickSelect = async source => page.getByRole('checkbox', {name:'Select card '+source, exact:true}).check();
    const libraryNav = () => page.locator(viewport.width < 769 ? '.bottom-tab' : '.sidebar-nav-minimal').getByRole('button', { name:'My Cards' }).click();
    await page.goto(app);
    await libraryNav();
    await page.getByRole('heading', { name:'My Cards' }).waitFor();
    await cardRow('猫').waitFor();
    await view('Difficult').getByText('1',{exact:true}).waitFor();
    await page.screenshot({path:`/tmp/sumi-library-en-${viewport.width}.png`,animations:'disabled'});
    await noOverflow('library');
    await view('Favorites').click();
    await page.getByText('No matching favorites').waitFor();
    await view('All cards').click();
    await page.getByRole('button',{name:'Favorite 猫',exact:true}).click();
    await page.getByRole('button',{name:'Remove favorite 猫',exact:true}).waitFor();
    assert.deepEqual(rows.get('a').tags,['animals','favorite',favorite]);
    assert.deepEqual(writes.at(-1).body,{tags:['animals','favorite',favorite],user_id:owner});
    assert.equal(rows.get('a').category,'original category');
    await view('Favorites').click();
    assert.equal(await page.locator('.library-card-row').count(),1);
    await view('Difficult').click();
    await cardRow('Travel tomorrow').waitFor();
    assert.equal(await page.locator('.library-card-row').count(),1);
    await view('All cards').click();
    await page.getByText('Filters',{exact:true}).click();
    await page.getByLabel('Original language').selectOption('es');
    await cardRow('Hola').waitFor();
    assert.equal(await page.locator('.library-card-row').count(),1);
    await page.getByLabel('Original language').selectOption('all');
    await page.getByRole('button',{name:'animals',exact:true}).click();
    await cardRow('猫').waitFor();
    assert.equal(await page.locator('.library-card-row').count(),1);
    await page.getByRole('button',{name:'All tags',exact:true}).click();
    await page.getByLabel('Translation shown').selectOption('es');
    await page.getByText('gato',{exact:true}).waitFor();
    await view('Decks').click();
    await page.getByRole('heading',{name:'Your decks'}).waitFor();
    await page.getByRole('button',{name:'Choose cards for a deck'}).click();
    await clickSelect('猫');
    await clickSelect('Travel tomorrow');
    await page.getByLabel('Deck name (new or existing)').fill('Travel study');
    failB = true;
    await page.getByRole('button',{name:'Apply to 2 selected'}).click();
    await page.getByRole('alert').getByText('Confirmed 1/2. 1 not confirmed. Refresh before retrying.').waitFor();
    assert(rows.get('a').tags.includes(deck) && rows.get('a').tags.includes(favorite));
    assert(!rows.get('b').tags.includes(deck));
    assert.equal(rows.get('a').front,'猫'); assert.equal(rows.get('a').notes,'Original notes');
    assert(await page.getByRole('checkbox',{name:'Select card Travel tomorrow'}).isChecked());
    assert(await page.getByRole('button',{name:'Apply to 1 selected'}).isDisabled());
    await noOverflow('bulk partial failure');
    // Changing views must not clear the unconfirmed-write lock.
    await view('Decks').click();
    assert(await page.getByRole('button',{name:'Choose cards for a deck'}).isDisabled());
    await page.getByRole('alert').getByText('Confirmed 1/2. 1 not confirmed. Refresh before retrying.').waitFor();
    await view('All cards').click();
    assert(await page.getByRole('button',{name:'Remove favorite 猫'}).isDisabled());
    // Re-select the failed card after leaving selection mode, but only after confirmed refresh.

    failB = false;
    await page.getByRole('button',{name:'Refresh cards'}).click();
    await page.getByRole('button',{name:'Select cards'}).click();
    await clickSelect('Travel tomorrow');
    await page.getByLabel('Action',{exact:true}).selectOption('deck-add');
    await page.getByLabel('Deck name (new or existing)').fill('Travel study');
    await page.getByRole('button',{name:'Apply to 1 selected'}).click();
    await page.getByText('1 cards updated; 0 already matched.').waitFor();
    assert(rows.get('b').tags.includes(deck));
    await view('Decks').click();
    await page.getByRole('button',{name:/Travel study.*2 cards/}).click();
    await page.getByRole('heading',{name:'Travel study'}).waitFor();
    assert.equal(await page.locator('.library-card-row').count(),2);
    await page.getByRole('button',{name:'Practise these cards'}).click();
    await page.getByRole('heading',{name:'Practice'}).waitFor();
    await page.getByText('1 / 2',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Back to library'}).click();
    await page.getByRole('heading',{name:'My Cards'}).waitFor();
    await view('Decks').click();
    await page.getByRole('button',{name:/Travel study.*2 cards/}).click();
    await page.getByRole('button',{name:'Select cards'}).click();
    await clickSelect('Travel tomorrow');
    await page.getByRole('button',{name:'Practise selected (1)'}).click();
    await page.getByText('1 / 1',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Back to library'}).click();
    await view('Decks').click();
    await page.getByRole('button',{name:/Travel study.*2 cards/}).click();
    await page.getByRole('button',{name:'Select cards'}).click();
    await clickSelect('Travel tomorrow');
    await page.getByLabel('Action',{exact:true}).selectOption('deck-remove');
    assert.equal(await page.getByLabel('Deck name',{exact:true}).inputValue(),'Travel study');
    await page.getByRole('button',{name:'Apply to 1 selected'}).click();
    await page.getByText('1 cards updated; 0 already matched.').waitFor();
    assert.equal(await page.locator('.library-card-row').count(),1);
    assert(rows.has('b') && !rows.get('b').tags.includes(deck));
    await view('All cards').click();
    await page.getByRole('button',{name:'Edit card 猫'}).click();
    const edit = page.getByRole('dialog',{name:'Edit Card'});
    assert.equal(await edit.getByRole('textbox',{name:'Tags',exact:true}).inputValue(),'animals, favorite');
    await edit.getByRole('textbox',{name:'Tags',exact:true}).fill('animals, favorite, new');
    await edit.getByRole('button',{name:'Save',exact:true}).click();
    await edit.waitFor({state:'detached'});
    await cardRow('猫').getByText('new',{exact:true}).waitFor();
    assert.deepEqual(rows.get('a').tags,['animals','favorite','new',favorite,deck]);
    assert.equal(rows.get('a').ja,'猫'); assert.equal(rows.get('a').en,'cat'); assert.equal(rows.get('a').es,'gato');
    await page.reload(); await libraryNav(); await cardRow('猫').waitFor();
    await view('Favorites').click(); assert.equal(await page.locator('.library-card-row').count(),1);
    if (viewport.width < 769) await page.getByRole('button',{name:'Switch to Japanese'}).click();
    else {
      await page.getByRole('button',{name:'Settings',exact:true}).click();
      await page.locator('#interface-language').selectOption('ja');
      await page.locator('.sidebar-nav-minimal').getByRole('button',{name:'マイカード'}).click();
    }
    await page.getByRole('heading',{name:'マイカード'}).waitFor();
    const japaneseViews=page.getByRole('group',{name:'カード一覧の表示'});
    await japaneseViews.getByRole('button',{name:/^デッキ/}).click();
    await page.getByRole('heading',{name:'マイデッキ'}).waitFor();
    await page.getByRole('button',{name:/Travel study.*1枚のカード/}).waitFor();
    await noOverflow('Japanese decks');
    await page.screenshot({path:`/tmp/sumi-library-ja-decks-${viewport.width}.png`,animations:'disabled'});
    await ctx.setOffline(true);
    // Navigate inside the loaded app; owner-scoped downloaded library is view/practice only.
    await page.locator(viewport.width < 769 ? '.bottom-tab' : '.sidebar-nav-minimal').getByRole('button',{name:'ホーム'}).click();
    await page.locator(viewport.width < 769 ? '.bottom-tab' : '.sidebar-nav-minimal').getByRole('button',{name:'マイカード'}).click();
    await page.getByText('ダウンロード済みのカードを表示しています。変更するにはオンラインで一覧を更新してください。').waitFor();
    assert(await page.getByRole('button',{name:'「猫」をお気に入りから外す'}).isDisabled());
    await page.getByRole('button',{name:'表示中のカードを練習'}).click();
    await page.getByText('1 / 3',{exact:true}).waitFor();
    await ctx.setOffline(false);
    assert(!external.some(r=>r.method==='DELETE'||/tts|explain/.test(r.path)));
    assert(syncBodies.every(body=>!body.events?.length));
    assert(syncBodies.every(body=>!body.preferences?.some(p=>p.key==='secondaryLang' && p.value==='es')));
    assert.deepEqual(errors,[]);
    console.log(`${viewport.width}x${viewport.height}: favorites, real difficult-state filter, independent display, tag/source filter, partial bulk failure/retry, deck membership and selected-card practice, edit metadata preservation, reload, Japanese deck view; no paid or destructive calls.`);
    await ctx.close();
  }
  await browser.close();
})().catch(err=>{console.error(err);process.exit(1);});
