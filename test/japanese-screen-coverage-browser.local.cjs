// Local mobile-only smoke test. All remote requests are intercepted; no real user or AI service is contacted.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/tmp/chromium', headless: true, args: ['--no-sandbox'] });
  const app = process.env.APP_URL || 'http://127.0.0.1:4184/';
  const api = 'kotolift.onrender.com';
  for (const viewport of [{ width: 393, height: 690 }, { width: 320, height: 568 }]) {
    const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
    const page = await context.newPage();
    const owner = 'japanese-ui-test-only';
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,DELETE,OPTIONS' };
    const generated = {
      detected_language: 'en', translations: { ja: '約束する', en: 'Make a promise', es: 'Hacer una promesa' },
      naturalness: { score_1_to_5: 5, comment: 'Natural expression in English.' },
      grammar_points: [{ title: 'Verb phrase', explanation: 'A generated explanation.', example: 'Make a promise.' }],
      vocabulary: [{ term: 'promise', meaning: 'A commitment' }],
      alternatives: [{ tone: 'formal', ja: '誓う', en: 'Pledge', es: 'Jurar' }], mistakes: [],
      suggested_flashcard: { tags: ['original-tag'] }, examples: [{ ja: '約束を守る。', en: 'Keep your promise.', es: 'Cumple tu promesa.' }]
    };
    let failLogin = true, failExplain = true, categories = [{ id: 'c1', name: 'Original Category', color: '#334455' }];
    const word = { id: 'w1', word: 'promise', level: 'B1', part_of_speech: 'noun', example_sentences: ['Keep your promise.'], categories: ['Original Category'] };
    const requests = [], errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url()), method = request.method();
      if (url.origin === new URL(app).origin) return route.continue();
      if (url.hostname !== api) return route.abort();
      if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
      requests.push({ path: url.pathname, method });
      const reply = (json, status = 200) => route.fulfill({ status, headers, json });
      if (url.pathname === '/api/health') return reply({ status: 'ok' });
      if (url.pathname === '/api/auth/login') {
        if (failLogin) { failLogin = false; return reply({ error: 'Invalid email or password' }, 401); }
        return reply({ token: 'fixture-only', user: { id: owner, name: 'Original Learner' } });
      }
      if (url.pathname === '/api/study/sync') return reply({ userId: owner, legacyStatus: 'none', states: [], preferences: [], accepted: (request.postDataJSON().events || []).map(e => e.id), discarded: [], stats: { days: [], points: 0 }, serverTime: Date.now() });
      if (url.pathname === '/api/flashcards') return reply({ userId: owner, flashcards: [] });
      if (url.pathname === '/api/vocabulary') return reply({ vocabulary: [word] });
      if (url.pathname === '/api/categories') {
        if (method === 'POST') { const category = { id: 'c2', name: request.postDataJSON().name, color: '#445566' }; categories = [...categories, category]; return reply({ category }); }
        return reply({ categories });
      }
      if (url.pathname === '/api/categories/c2' && method === 'DELETE') { categories = categories.filter(c => c.id !== 'c2'); return reply({ success: true }); }
      if (url.pathname === '/api/explain' && method === 'POST') {
        if (failExplain) { failExplain = false; return reply({ error: 'Explanation service temporarily unavailable' }, 503); }
        assert.equal(request.postDataJSON().sentence, 'Make a promise');
        return reply(generated);
      }
      return reply({ error: 'fixture only' }, 404);
    });
    const fit = async label => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, label + ' has no horizontal page overflow');
    await page.goto(app);
    await page.getByRole('button', { name: 'Continue with Google' }).waitFor();
    await page.getByRole('button', { name: 'Switch to Japanese' }).click();
    await page.getByRole('button', { name: 'Googleで続ける' }).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), 'ja');
    await page.reload();
    await page.getByRole('button', { name: 'Googleで続ける' }).waitFor();
    await fit('Japanese login');
    await page.getByRole('button', { name: 'メールアドレスで続ける' }).click();
    await page.getByRole('button', { name: '新規登録' }).click();
    await page.getByRole('heading', { name: 'アカウントを作成' }).waitFor();
    await page.getByRole('textbox', { name: '名前（任意）' }).waitFor();
    await page.getByRole('button', { name: '戻る', exact: true }).click();
    await page.getByRole('button', { name: 'メールアドレスで続ける' }).click();
    await page.getByRole('textbox', { name: 'メールアドレス' }).fill('test@example.invalid');
    await page.getByLabel('パスワード').fill('fixture-password');
    await page.getByRole('button', { name: 'ログイン', exact: true }).click();
    await page.getByRole('alert').getByText('メールアドレスまたはパスワードが正しくありません。').waitFor();
    await page.getByRole('button', { name: 'ログイン', exact: true }).click();
    await page.getByRole('heading', { name: '今日も学習しよう！' }).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), 'ja');
    await page.getByRole('button', { name: 'メニューを開く' }).click();
    await page.getByRole('button', { name: 'プロフィール', exact: true }).click();
    await page.getByRole('heading', { name: 'プロフィール' }).waitFor();
    await page.getByText('表示名', { exact: true }).waitFor();
    await page.getByText('Original Learner', { exact: true }).last().waitFor();
    await page.getByRole('button', { name: '編集', exact: true }).click();
    await page.getByRole('textbox', { name: '名前' }).fill('Original New Name');
    await page.getByRole('button', { name: '保存', exact: true }).click();
    await page.getByText('Original New Name', { exact: true }).last().waitFor();
    await fit('Japanese profile');
    await page.getByRole('button', { name: 'メニューを開く' }).click();
    await page.getByRole('button', { name: '単語帳', exact: true }).click();
    await page.getByRole('heading', { name: '単語帳' }).waitFor();
    await page.getByText('名詞', { exact: true }).waitFor();
    await page.getByRole('textbox', { name: '単語を検索…' }).fill('promise');
    await page.getByRole('button', { name: '検索', exact: true }).click();
    await page.getByRole('button', { name: 'レベル: すべて' }).click();
    await page.getByRole('button', { name: 'B1', exact: true }).click();
    await page.getByRole('button', { name: '管理' }).click();
    await page.getByRole('heading', { name: 'カテゴリーを管理' }).waitFor();
    await page.getByRole('textbox', { name: '新しいカテゴリー…' }).fill('Original New Category');
    await page.getByRole('button', { name: 'カテゴリーを追加' }).click();
    await page.getByText('Original New Category', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'カテゴリー「Original New Category」を削除' }).click();
    await page.getByText('Original New Category', { exact: true }).waitFor({ state: 'detached' });
    await page.getByRole('button', { name: '閉じる', exact: true }).click();
    await page.getByText('promise', { exact: true }).click();
    await page.getByRole('heading', { name: 'カテゴリー', exact: true }).waitFor();
    await page.getByRole('heading', { name: '例文' }).waitFor();
    await page.getByText('Keep your promise.', { exact: true }).waitFor();
    await page.getByRole('button', { name: '戻る', exact: true }).click();
    await fit('Japanese vocabulary');
    const nav = page.getByRole('navigation', { name: 'メインメニュー' });
    await nav.getByRole('button', { name: 'ホーム', exact: true }).click();
    await page.getByText('文を解説', { exact: true }).click();
    await page.getByRole('textbox', { name: '日本語・英語・スペイン語の文を入力…' }).fill('Make a promise');
    await page.getByRole('button', { name: '解説', exact: true }).click();
    await page.getByText('解説サービスは現在利用できません。', { exact: true }).waitFor();
    await page.getByRole('button', { name: '解説', exact: true }).click();
    await page.getByText('入力言語：英語').waitFor();
    await page.getByRole('button', { name: '翻訳', exact: true }).click();
    await page.getByText('約束する', { exact: false }).first().waitFor();
    await page.getByRole('button', { name: '文法ポイント' }).click();
    await page.getByText('A generated explanation.').waitFor();
    await page.getByRole('button', { name: '別の言い方' }).click();
    await page.getByText('フォーマル', { exact: true }).waitFor();
    await page.getByRole('button', { name: '例文（1件）' }).click();
    await page.getByRole('button', { name: 'カードとして追加' }).waitFor();
    await page.getByRole('button', { name: '誤り・注意点' }).click();
    await page.getByText('誤りは見つかりませんでした！').waitFor();
    await page.getByRole('heading', { name: 'カードを作成' }).waitFor();
    await page.getByRole('textbox', { name: '英語の文' }).waitFor();
    assert.equal(await page.getByRole('textbox', { name: 'タグ（カンマ区切り）' }).inputValue(), 'original-tag');
    await fit('Japanese explanation');
    await page.getByRole('button', { name: '英語に切り替える' }).click();
    await page.getByRole('button', { name: 'Translations', exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Create Flashcard' }).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    assert.equal(requests.filter(r => r.path === '/api/explain').length, 2);
    assert.deepEqual(errors, []);
    console.log(`${viewport.width}x${viewport.height}: Japanese login/error/register, account language carryover, profile edit, vocabulary search/level/category/word detail, explanation/error/sections, English switch all passed; remote API mocked.`);
    await context.close();
  }
  await browser.close();
})().catch(err => { console.error(err); process.exit(1); });
