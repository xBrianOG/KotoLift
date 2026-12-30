// Exercises the real local UI using an entirely fictional account, intercepted APIs and a mock device voice.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const lambda = process.env.CHROMIUM_MODULE ? require(process.env.CHROMIUM_MODULE) : null;
  const browser = await chromium.launch({ executablePath: lambda ? await lambda.default.executablePath() : process.env.CHROMIUM_PATH || '/tmp/chromium', headless: true, args: lambda ? lambda.default.args : ['--no-sandbox'] });
  const app = process.env.APP_URL || 'http://127.0.0.1:4185/';
  const english = ['Nice to meet you.', 'I’m from Japan.', 'Where are you from?', 'I’m learning English.', 'What do you like to do?'];
  const japanese = ['はじめまして。', '日本出身です。', 'どちらの出身ですか？', '英語を勉強しています。', '何をするのが好きですか？'];
  for (const viewport of [{ width: 393, height: 690 }, { width: 320, height: 568 }]) {
    const owner = 'guided-fixture';
    const ctx = await browser.newContext({ viewport, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [], external = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url()), method = route.request().method();
      if (url.origin === new URL(app).origin) { if (url.pathname.endsWith('/45a60eb3e4100847a500.mp3')) return route.fulfill({status:503,body:'fixture unavailable'}); return route.continue(); }
      if (url.hostname !== 'kotolift.onrender.com') return route.abort();
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
      if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
      external.push(url.pathname);
      if (url.pathname === '/api/study/sync') return route.fulfill({ status: 200, headers, json: { userId: owner, legacyStatus: 'none', states: [], preferences: [{ key: 'nativeLang', value: 'ja', updatedAt: 1 }, { key: 'secondaryLang', value: 'en', updatedAt: 1 }], accepted: [], discarded: [], stats: { days: [], points: 0 }, serverTime: Date.now() } });
      if (url.pathname === '/api/flashcards') return route.fulfill({ status: 200, headers, json: { userId: owner, flashcards: [] } });
      return route.fulfill({ status: 404, headers, json: { error: 'fixture only' } });
    });
    await page.addInitScript(({ owner }) => {
      localStorage.setItem('auth.token', 'fixture-only-never-sent');
      localStorage.setItem('auth.user', JSON.stringify({ id: owner, name: 'Learner' }));
      if (!localStorage.getItem('sumitomo.interface-language.v1:' + owner)) localStorage.setItem('sumitomo.interface-language.v1:' + owner, 'ja');
      localStorage.setItem('english-phrase-practice:v1:' + owner + ':recognize', '{"daily-1":{"attempts":7,"correct":6,"streak":2,"last":100}}');
      window.__voiceCalls = [];
      window.__noVoice = false;
      window.__failVoice = false;
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
        getVoices: () => window.__noVoice ? [] : [{ lang: 'en-US', default: true, localService: true, name: 'Fixture voice' }],
        speak: utterance => { window.__voiceCalls.push(utterance.text); setTimeout(() => window.__failVoice ? utterance.onerror?.({error:'voice-unavailable'}) : utterance.onend?.(), 25); },
        cancel: () => {},
      } });
      Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: class { constructor(text) { this.text = text; } } });
    }, { owner });
    const fit = async (label, selector) => {
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, label + ' horizontal overflow');
      if (selector) {
        const nav = await page.getByRole('navigation', { name: /メインメニュー|Main navigation/ }).boundingBox();
        const btn = await selector.boundingBox();
        assert(btn && nav && btn.x >= 0 && btn.x + btn.width <= viewport.width && btn.y >= 0 && btn.y + btn.height <= nav.y + 1, label + ' action outside visible area: ' + JSON.stringify({ btn, nav }));
      }
    };
    const open = async () => {
      await page.getByText('今日の英語', { exact: true }).click();
      await page.getByRole('heading', { name: '英会話ステップ学習' }).waitFor();
    };
    await page.goto(app);
    await open();
    await page.getByRole('button', { name: 'A2・基礎' }).click();
    await page.getByRole('heading', { name: '待ち合わせの会話' }).waitFor();
    await page.getByRole('button', { name: 'A1・初級' }).click();
    await page.getByRole('heading', { name: '初対面の会話' }).waitFor();
    await page.getByText('直近の入力練習で0/85表現が一致').waitFor();
    await fit('guided menu', page.getByRole('button', { name: 'レッスンを始める' }));
    await page.screenshot({ path: `/tmp/sumi-guided-menu-${viewport.width}.png`, animations: 'disabled' });
    await page.getByRole('button', { name: 'レッスンを始める' }).click();
    await page.getByRole('heading', { name: 'フレーズを学ぼう' }).waitFor();
    assert.deepEqual(await page.evaluate(() => window.__voiceCalls), []);
    for (let i = 0; i < english.length; i++) {
      await page.getByRole('heading', { name: english[i], exact: true }).waitFor();
      const next = page.getByRole('button', { name: i === 4 ? '聞き取りを始める' : '次のフレーズ' });
      await fit('preview ' + i, next);
      await next.click();
    }
    await page.getByRole('heading', { name: '聞いて選ぼう' }).waitFor();
    for (let i = 0; i < english.length; i++) {
      const option = page.getByRole('button', { name: japanese[i], exact: true });
      assert(await option.isDisabled(), 'meaning option must wait for sound or text');
      assert(!await page.getByRole('heading', { name: english[i], exact: true }).isVisible(), 'audio-only question leaked source');
      await page.getByRole('button', { name: '音声を聞く' }).click();
      if(i===1){
        await page.getByText('選択した音声を再生できませんでした。もう一度タップしてください。').waitFor();
        assert(await option.isDisabled(), 'failed recording must not count as listening');
        assert.equal(await page.getByRole('button',{name:'端末音声を試す'}).count(),0);
        await page.getByRole('button', { name: '文字で確認する' }).click();
        await page.getByText('文字を表示したため、聞き取りではなく読解として記録します。').waitFor();
      }
      await option.click();
      await page.getByText('正解！', { exact: true }).waitFor();
      const next = page.getByRole('button', { name: '次へ', exact: true });
      await fit('choice feedback ' + i, next);
      await next.click();
    }
    assert.equal(await page.evaluate(() => window.__voiceCalls.length), 0, 'no device voice fallback');
    await page.getByRole('heading', { name: '思い出して入力' }).waitFor();
    for (let i = 0; i < english.length; i++) {
      await page.getByRole('heading', { name: japanese[i], exact: true }).waitFor();
      assert(!await page.getByRole('heading', { name: english[i], exact: true }).isVisible(), 'typed prompt leaked answer');
      const check = page.getByRole('button', { name: '答え合わせ' });
      assert(await check.isDisabled(), 'empty answer must not submit');
      await page.getByRole('textbox', { name: '英語の回答' }).fill(i === 0 ? 'NICE to meet you' : i === 1 ? 'I am from France.' : english[i]);
      await fit('typed question ' + i, check);
      await check.click();
      await page.getByText(i === 1 ? 'お手本と見比べよう' : '正解！', { exact: true }).waitFor();
      if (i === 1) {
        await page.getByRole('heading', { name: english[i], exact: true }).waitFor();
        await page.screenshot({ path: `/tmp/sumi-guided-recall-${viewport.width}.png`, animations: 'disabled' });
      }
      const next = page.getByRole('button', { name: '次へ', exact: true });
      await fit('typed feedback ' + i, next);
      await next.click();
    }
    await page.getByRole('heading', { name: '学習完了！' }).waitFor();
    await page.getByText('聞き取り：4/4問').waitFor();
    await page.getByText('文字での確認：1/1問').waitFor();
    await page.getByText('入力練習：4/5問').waitFor();
    await page.getByRole('button', { name: 'ステップ学習に戻る' }).click();
    await page.getByRole('button', { name: '苦手な1表現を復習' }).waitFor();
    await page.reload();
    await open();
    await page.getByText('直近の入力練習で4/85表現が一致').waitFor();
    await page.getByText('学習完了：1回').waitFor();
    await page.getByRole('button', { name: '苦手な1表現を復習' }).click();
    await page.getByRole('heading', { name: '日本出身です。', exact: true }).waitFor();
    await page.getByRole('textbox', { name: '英語の回答' }).fill('I come from Japan');
    await page.getByRole('button', { name: '答え合わせ' }).click();
    await page.getByText('正解！', { exact: true }).waitFor();
    await page.getByRole('button', { name: '次へ', exact: true }).click();
    await page.getByText('入力練習：1/1問').waitFor();
    await page.getByRole('button', { name: 'ステップ学習に戻る' }).click();
    await page.getByRole('heading', { name: 'お出かけ英会話' }).waitFor();
    await page.getByText('直近の入力練習で5/85表現が一致').waitFor();
    await page.getByRole('button', { name: '英語に切り替える' }).click();
    await page.getByRole('heading', { name: 'Guided English path' }).waitFor();
    await page.getByRole('button', { name: 'A2 · Elementary' }).click();
    await page.getByRole('heading', { name: 'Making arrangements' }).waitFor();
    assert(await page.getByRole('button', { name: 'Start 10 questions' }).first().isVisible(), 'existing quick packs removed');
    await page.getByText('All guided lessons',{exact:true}).click();
    await page.getByRole('button',{name:'Start Messages and phone calls'}).click();
    await page.getByRole('heading',{name:'Sorry I missed your call.',exact:true}).waitFor();
    await fit('new lesson preview',page.getByRole('button',{name:'Next phrase'}));
    await page.screenshot({path:`/tmp/sumi-new-guided-phone-${viewport.width}.png`,animations:'disabled'});
    await page.getByRole('button',{name:'Back to learning path'}).click();

    await page.getByText('All guided lessons',{exact:true}).click();
    await page.getByRole('button',{name:'Start Making everyday choices'}).click();
    await page.getByRole('heading',{name:'I’d rather stay in tonight.',exact:true}).waitFor();
    await fit('expanded A2 lesson',page.getByRole('button',{name:'Next phrase'}));
    await page.screenshot({path:`/tmp/sumi-expanded-a2-${viewport.width}.png`,animations:'disabled'});
    await page.getByRole('button',{name:'Back to learning path'}).click();
    await page.getByRole('button',{name:'A1 · Beginner'}).click();
    await page.getByText('All guided lessons',{exact:true}).click();
    await page.getByRole('button',{name:'Start At home'}).click();
    await page.getByRole('heading',{name:'I’m making dinner.',exact:true}).waitFor();
    await fit('expanded A1 lesson',page.getByRole('button',{name:'Next phrase'}));
    await page.screenshot({path:`/tmp/sumi-expanded-a1-${viewport.width}.png`,animations:'disabled'});
    await page.getByRole('button',{name:'Back to learning path'}).click();
    await page.getByRole('button',{name:'Switch to Japanese'}).click();
    await page.getByText('すべてのステップ学習レッスン',{exact:true}).click();
    await page.getByRole('button',{name:'「家での会話」を始める'}).click();
    const newEnglish=['I’m making dinner.','Can you open the window?','I need to do the laundry.','Where did you put the keys?','We’re out of milk.'];
    const newJapanese=['夕食を作っています。','窓を開けてくれる？','洗濯をしなければなりません。','鍵をどこに置いたの？','牛乳がなくなりました。'];
    await page.getByRole('heading',{name:'フレーズを学ぼう'}).waitFor();
    await page.screenshot({path:`/tmp/sumi-expanded-japanese-${viewport.width}.png`,animations:'disabled'});
    for(let i=0;i<5;i++){
      await page.getByRole('heading',{name:newEnglish[i],exact:true}).waitFor();
      const next=page.getByRole('button',{name:i===4?'聞き取りを始める':'次のフレーズ'});
      await fit('expanded Japanese preview '+i,next);await next.click();
    }
    for(let i=0;i<5;i++){
      const opt=page.getByRole('button',{name:newJapanese[i],exact:true});
      assert(await opt.isDisabled());
      await page.getByRole('button',{name:'音声を聞く'}).click();await opt.click();
      await page.getByText('正解！',{exact:true}).waitFor();
      await page.getByRole('button',{name:'次へ',exact:true}).click();
    }
    for(let i=0;i<5;i++){
      await page.getByRole('heading',{name:newJapanese[i],exact:true}).waitFor();
      await page.getByRole('textbox',{name:'英語の回答'}).fill(i===0?'I am cooking dinner':newEnglish[i]);
      await page.getByRole('button',{name:'答え合わせ'}).click();
      await page.getByText('正解！',{exact:true}).waitFor();await page.getByRole('button',{name:'次へ',exact:true}).click();
    }
    await page.getByText('聞き取り：5/5問').waitFor();
    await page.getByText('入力練習：5/5問').waitFor();
    await page.getByRole('button',{name:'ステップ学習に戻る'}).click();
    await page.getByText('直近の入力練習で10/85表現が一致').waitFor();
    await page.getByRole('button',{name:'B1・中級'}).click();
    await page.getByRole('heading',{name:'気持ちの意図を正確に伝える'}).waitFor();
    await page.getByRole('button',{name:'レッスンを始める'}).click();
    await page.getByRole('heading',{name:'I didn’t mean to upset you.',exact:true}).waitFor();
    await page.getByText('mean to + 動詞は意図する。mean -ing は「〜することを意味する」。didn’t mean は過去の意図の否定。').waitFor();
    await page.locator('main').evaluate(el=>el.scrollBy(0,el.scrollHeight));
    await fit('new B1 first preview (after scroll on shortest viewport)',page.getByRole('button',{name:'次のフレーズ'}));
    await page.screenshot({path:`/tmp/sumi-guided-b1-${viewport.width}.png`,animations:'disabled'});
    await page.getByRole('button',{name:'ステップ学習に戻る'}).click();
    await page.reload();await open();
    await page.getByRole('heading',{name:'気持ちの意図を正確に伝える'}).waitFor();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('english-phrase-practice:v1:guided-fixture:recognize'))['daily-1'].attempts), 7);
    assert.deepEqual(errors, []);
    assert(!external.some(p => /tts|explain/.test(p)), 'paid provider was called');
    console.log(`${viewport.width}x${viewport.height}: level selection, five previews, audio-only recognition, unavailable-voice reading fallback, five typed recalls, correction, persistent weak review, next lesson, bilingual UI, previous progress preserved; new home lesson completed in Japanese UI; no AI request.`);
    await ctx.close();
  }
  await browser.close();
})().catch(err => { console.error(err); process.exit(1); });
