// Goods registered in Studio alone (migration 37), against real Auth, PostgREST and PostgreSQL 17, with stored pages switched on as on the
// host: new series, new products and new PDF languages appear on the site without a line of code, a new build or a restart.
// Synthetic PDFs and invented sales addresses only; nothing here is a product of the shop. See README.md.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, afterEach, before, test } from 'node:test';
import { join } from 'node:path';
import { testPdf } from '../support/pdf.mjs';
import { openDesk } from './goods-desk.mjs';
import { appUrl, gatewayUrl, repo, test as shut } from './stack.mjs';

let desk, build, stack, page, visitor, rows, newSeries, openImport, put, states, csvOf, publishNew;
const nn = (n) => String(n).padStart(2, '0'), shopUrl = (name) => `https://example-shop.gumroad.com/l/${name}`;
const pdf = (name, pages, size) => ({ name, mimeType: 'application/pdf', buffer: testPdf(name, pages, size) });
// Pictures for the owner's manual, only when a folder is named.
const shot = async (name, target = page) => { if (process.env.COCONENNE_SHOTS) await target.screenshot({ path: join(process.env.COCONENNE_SHOTS, `${name}.jpg`), type: 'jpeg', quality: 84 }); };
const visit = async (path) => { const answer = await visitor.goto(path); return answer.status(); };
const publicRows = async (kind) => (await fetch(`${gatewayUrl}/rest/v1/rpc/content_public`, { method: 'POST', headers: { apikey: stack.keys.anon, 'content-type': 'application/json' }, body: JSON.stringify({ p_kind: kind }) })).json();
const media = async (id, size = 'original') => (await fetch(`${appUrl}/api/media/${id}/${size}`)).status;
const sitemaps = async () => { const index = await (await fetch(`${appUrl}/sitemap.xml`)).text(); return (await Promise.all([...index.matchAll(/<loc>https?:\/\/[^/]+([^<]+)<\/loc>/g)].map(async ([, path]) => (await fetch(appUrl + path)).text()))).join('\n'); };

before(async () => {
  desk = await openDesk();
  ({ stack, page, visitor, rows, newSeries, openImport, put, states, csvOf, publishNew } = desk);
  build = readFileSync(join(repo, '.next', 'BUILD_ID'), 'utf8');
}, { timeout: 120_000 });
after(() => desk?.close());


afterEach(async (context) => { if (context.passed === false) await page?.screenshot({ path: join(stack.work, `${context.name.slice(0, 7)}.png`), fullPage: true }).catch(() => {}); });

test('GOODS-A ten volumes explained in English: one import, one publication, only on the English shelf', async () => {
  for (const path of ['/books', '/en/books', '/ja/books']) assert.equal(await visit(path), 200, path); // stored before anything is registered
  assert.equal(await visit('/en/products/talk-en-01'), 404);
  await newSeries({ key: 'talk-en', name: '합성 영어 해설 회화', learning: 'ko', explanation: 'en', own: 'Synthetic Conversation Series' });
  await openImport({ series: 'talk-en', price: '3.99' });
  const files = Array.from({ length: 10 }, (_, n) => pdf(`Synthetic_Korean_EN_Vol${n + 1}.pdf`, 20 + n));
  await put([...files, csvOf(files.map((file, n) => [file.name, n + 1, `Synthetic Conversation ${n + 1}`, `Talk, volume ${n + 1}.`, '', shopUrl(`talk-en?variant=${n + 1}`), '3 4 5']))]);
  await states('ready', 10);
  // The connection breaks for one picture: that file alone fails, and is taken up where it stopped.
  let broken = '';
  stack.gateway.hooks.before = (method, path) => { // a browser tries a cut connection again by itself, so this picture stays unreachable
    const id = method === 'PUT' && /content-media\/([0-9a-f-]{36})\//.exec(path)?.[1];
    if (id && !broken && stack.gateway.files.size > 20) broken = id;
    return id && id === broken ? 'drop' : null;
  };
  await page.getByRole('button', { name: '10개를 초안으로 저장' }).click();
  await states('done', 9); await states('failed', 1); await page.getByRole('heading', { name: '3. 확인하고 저장하기' }).evaluate((node) => node.scrollIntoView()); await shot('failed-retry');
  stack.gateway.hooks.before = null;
  await page.getByRole('button', { name: '실패한 파일만 다시' }).click();
  await states('done', 10);
  assert.deepEqual((await rows(`select content #> '{shared,page_numbers}' as pages from private.content_versions where kind = 'pdf' order by key`)).map(({ pages }) => pages.join()), Array(10).fill('3,4,5'), 'the pages of the list, for every file');
  assert.equal(await visit('/en/products/talk-en-01'), 404, 'a draft is not public');
  const [{ content }] = await rows(`select content from private.content_versions where kind = 'item' and key = 'talk-en-01'`);
  assert.equal(await media(content.shared.cover_media), 404, 'nor are its pictures');
  await publishNew(21);
  await visit('/en/books');
  assert.equal(await visitor.locator('a[href="/en/products/talk-en-10"]').count() > 0, true);
  assert.equal(await visitor.locator('a[href^="/en/products/talk-en-"]:has(img)').count(), 10);
  for (const path of ['/books', '/ja/books']) { await visit(path); assert.equal(await visitor.locator('a[href*="talk-en"]').count(), 0, path); }
  assert.equal(await visit('/en/products/talk-en-03'), 200);
  assert.equal(await visitor.locator('[data-shop="book"] a[data-offer=true]').getAttribute('href'), shopUrl('talk-en?variant=3'));
  assert.match(await visitor.locator('main').innerText(), /Synthetic Conversation 3[\s\S]*\$3\.99[\s\S]*PDF · A4 · 22 pages/);
  assert.equal(await media(content.shared.cover_media), 200);
});

test('GOODS-B ten volumes explained in Japanese: only on the Japanese shelf', async () => {
  await newSeries({ key: 'talk-ja', name: '합성 일본어 해설 회화', learning: 'ko', explanation: 'ja', own: '合成会話シリーズ' });
  await openImport({ series: 'talk-ja', price: '3.99' });
  const files = Array.from({ length: 10 }, (_, n) => pdf(`Synthetic_Korean_JA_Vol${n + 1}.pdf`, 24 + n));
  await put([...files, csvOf(files.map((file, n) => [file.name, n + 1, `合成会話 ${n + 1}`, `合成の説明 ${n + 1}`, '', shopUrl(`talk-ja?variant=${n + 1}`), '2-4']))]);
  await states('ready', 10);
  await page.getByRole('button', { name: '10개를 초안으로 저장' }).click();
  await states('done', 10);
  await publishNew(21);
  await visit('/ja/books'); assert.equal(await visitor.locator('a[href^="/ja/products/talk-ja-"]:has(img)').count(), 10);
  for (const path of ['/books', '/en/books']) { await visit(path); assert.equal(await visitor.locator('a[href*="talk-ja"]').count(), 0, path); }
});

test('GOODS-C a new category and a new series in Korean, dropped file by file; the same file twice is refused', async () => {
  await page.goto('/studio/goods');
  const form = page.locator('[data-goods-new]');
  await form.getByLabel('무엇을 만드나요').selectOption('category');
  await form.getByLabel('한국어 이름').fill('합성 새 분류'); await form.getByLabel(/^주소 이름/).fill('newshelf');
  await form.getByRole('button', { name: '초안 만들기' }).click();
  await page.waitForURL('**/studio/goods/category/newshelf');
  await page.goto('/studio/goods');
  await form.getByLabel('상품 분류').selectOption('newshelf');
  await form.getByLabel('한국어 이름').fill('합성 일본어 회화'); await form.getByLabel(/^주소 이름/).fill('talk-ko');
  await form.getByLabel('배우는 언어').selectOption('ja'); await form.getByLabel('설명 언어').selectOption('ko');
  await form.getByRole('button', { name: '초안 만들기' }).click();
  await page.waitForURL('**/studio/goods/collection/talk-ko');
  await openImport({ series: 'talk-ko', price: '4.50' });
  const files = [1, 2].map((n) => pdf(`합성 회화 ${n}권.pdf`, 12 + n));
  await put(files); await states('ready', 2);
  for (const n of [1, 2]) { const row = page.locator(`[data-import-row="합성 회화 ${n}권.pdf"]`); await row.getByLabel(/한 문장 소개/).fill(`합성 소개 ${n}`); await row.getByLabel('Gumroad 주소').fill(shopUrl(`talk-ko-${n}`)); }
  // Choosing the last page warns: it reads like answers.
  const first = page.locator('[data-import-row="합성 회화 1권.pdf"]');
  await first.getByRole('button', { name: /공개할 쪽 고르기/ }).click();
  await first.getByRole('button', { name: /다음 1쪽 더 보기/ }).click();
  await first.locator('button[data-page="13"]').filter({ hasText: '정답 쪽으로 보임' }).waitFor();
  await first.getByRole('button', { name: '쪽 고르기 닫기' }).click();
  await page.getByRole('button', { name: '2개를 초안으로 저장' }).click();
  await states('done', 2);
  await put([{ ...files[0], name: '이름만 바꾼 파일.pdf' }]);
  await states('known', 1);
  await publishNew(6);
  await visit('/books');
  assert.match(await visitor.locator('main').innerText(), /합성 새 분류[\s\S]*합성 일본어 회화[\s\S]*\$4\.50/);
  assert.equal(await visitor.locator('a[href^="/products/talk-ko-"]:has(img)').count(), 2);
});

test('GOODS-D a Japanese PDF beside the Korean and English ones of a diary: no product is copied', async () => {
  const count = async () => (await rows('select count(*)::int as n from public.products'))[0].n, before = await count(), diary = '/ja/products/diary-000043';
  await visit(diary);
  assert.match(await visitor.locator('main').innerText(), /日本語版はありません/);
  assert.equal(await visitor.locator('[data-edition-option="ja"]').count(), 0);
  await openImport({ diary: true, language: 'ja', price: '20.99' });
  await put(['sage', 'oatmeal'].map((colour) => pdf(`coconenne_5year_dated_2027_2031_photo_${colour}_JA.pdf`, 40, [600, 800])).map((file, n) => ({ ...file, buffer: testPdf(`${file.name}${n}`, 40, [600, 800]) })));
  await states('extra', 1); await states('ready', 1);
  const row = page.locator('[data-import-row][data-state="ready"]');
  assert.match(await row.innerText(), /oatmeal/);
  assert.match(await row.innerText(), /일본어 글자가 거의 없습니다/, 'the test file is in English, and that is said');
  await row.getByLabel('Gumroad 주소').fill(shopUrl('diary-5-ja'));
  await page.getByRole('heading', { name: '3. 확인하고 저장하기' }).evaluate((node) => node.scrollIntoView()); await shot('diary-ready');
  await page.getByRole('button', { name: '1개를 초안으로 저장' }).click();
  await states('done', 1);
  await visit(diary);
  assert.equal(await visitor.locator('[data-edition-option="ja"]').count(), 0, 'still a draft');
  await publishNew(1);
  await visit(diary);
  assert.equal(await visitor.locator('[data-edition-option]').count(), 3); await shot('diary-site', visitor);
  assert.doesNotMatch(await visitor.locator('main').innerText(), /日本語版はありません/);
  assert.match(await visitor.locator('[data-shop-faq]').textContent(), /日本語版があるダイアリーは/, 'and the answer to the question about it follows');
  assert.doesNotMatch(await visitor.locator('meta[name=description]').getAttribute('content'), /日本語版はありません/);
  assert.equal(await visitor.locator('[data-shop="diary"] [data-offer-state] a[data-offer=true]').getAttribute('href'), shopUrl('diary-5-ja'));
  await visit('/ja/products/diary-000042'); assert.equal(await visitor.locator('[data-edition-option="ja"]').count(), 1, 'the other colour has it as well');
  assert.equal(await count(), before);
});

test('GOODS-E a wrong edition is corrected, taken back, and an earlier version returns', async () => {
  const path = '/en/products/talk-en-02', button = visitor.locator('a[data-offer=true]'), studio = '/studio/goods/pdf/talk-en-02--en';
  const publish = async () => { await page.getByRole('button', { name: '공개하기…' }).click(); await page.getByRole('button', { name: '지금 공개' }).click(); await page.locator('[data-publish-panel]').waitFor({ state: 'detached' }); await page.locator('[data-save-state="saved"]').waitFor(); };
  await page.goto(studio);
  await page.getByLabel('Gumroad 상품 주소').fill(shopUrl('corrected')); await page.getByLabel('가격 (달러)').fill('5.25');
  await page.getByLabel('Gumroad 상품 주소').scrollIntoViewIfNeeded(); await shot('edit-link');
  await page.getByRole('button', { name: '공개하기…' }).click(); await page.getByRole('button', { name: '지금 공개' }).waitFor(); await page.locator('[data-publish-panel]').scrollIntoViewIfNeeded(); await shot('publish-panel'); await page.reload(); await page.getByLabel('Gumroad 상품 주소').fill(shopUrl('corrected')); await page.getByLabel('가격 (달러)').fill('5.25');
  await publish();
  await visit(path);
  assert.equal(await button.getAttribute('href'), shopUrl('corrected'));
  assert.match(await visitor.locator('main').innerText(), /\$5\.25/);
  await page.goto(studio);
  await page.getByRole('button', { name: /이전 버전/ }).click();
  await page.locator('details').filter({ hasText: '버전 1' }).first().locator('summary').click(); await shot('versions');
  await page.getByRole('button', { name: '이 버전을 새 초안으로' }).last().click();
  await page.getByText('공개 중 · 고치는 중').waitFor();
  await publish();
  await visit(path); assert.equal(await button.getAttribute('href'), shopUrl('talk-en?variant=2'));
  const cover = (await rows(`select content from private.content_versions where kind = 'item' and key = 'talk-en-02' and state = 'published'`))[0].content.shared.cover_media;
  await page.goto('/studio/goods/item/talk-en-02');
  await page.getByRole('button', { name: '비공개로 바꾸기…' }).click(); await page.getByRole('button', { name: '상품만 비공개' }).click();
  await page.getByRole('button', { name: '다시 보이기' }).waitFor(); await shot('hidden');
  assert.equal(await visit(path), 404); assert.equal(await media(cover), 404);
  await visit('/en/books'); assert.equal(await visitor.locator('a[href^="/en/products/talk-en-"]:has(img)').count(), 9);
  await page.getByRole('button', { name: '다시 보이기' }).click();
  await page.getByRole('button', { name: '비공개로 바꾸기' }).waitFor();
  assert.equal(await visit(path), 200);
});

test('GOODS-F the draft is seen on the real page before publication; the program was neither changed nor started again', async () => {
  await page.goto('/studio/goods/pdf/talk-en-05--en');
  await page.getByLabel('가격 (달러)').fill('7.77');
  await page.getByRole('button', { name: '미리보기' }).click();
  await page.waitForURL('**/studio/preview**');
  await page.frameLocator('iframe').getByText('$7.77').first().waitFor(); await shot('preview');
  await visit('/en/products/talk-en-05'); assert.doesNotMatch(await visitor.locator('main').innerText(), /7\.77/);
  assert.equal(readFileSync(join(repo, '.next', 'BUILD_ID'), 'utf8'), build);
  assert.equal(stack.gateway.log.length > 0, true);
});

test('GOODS-G search: title, canonical, structured data and sitemap come with the product, each only in its own language', async () => {
  await visit('/en/products/talk-en-03');
  assert.match(await visitor.title(), /Synthetic Conversation 3/);
  assert.match(await visitor.locator('link[rel=canonical]').getAttribute('href'), /\/en\/products\/talk-en-03$/);
  if (shut) { assert.match(await visitor.locator('meta[name=robots]').getAttribute('content'), /noindex, nofollow/); assert.equal(await sitemaps(), '', 'a test deployment has no sitemap, whatever its database says'); return; }
  assert.doesNotMatch(await visitor.locator('meta[name=robots]').getAttribute('content') ?? '', /noindex/);
  const data = (await visitor.locator('script[type="application/ld+json"]').allInnerTexts()).join('');
  // Its pictures are named by their address on this site, which crawlers may fetch, never by two addresses joined (DEC-186).
  const named = [...data.matchAll(/"image":"([^"]+)"/g)].map((match) => match[1]); for (const meta of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) named.push(await visitor.locator(meta).first().getAttribute('content'));
  assert.ok(named.length >= 3); for (const src of named) { assert.match(src, /^https:\/\/coconenne\.net\/api\/media\/[0-9a-f-]{36}\/(original|\d+)$/); const answer = await fetch(src.replace('https://coconenne.net', appUrl)); assert.equal(answer.status, 200); assert.equal(answer.headers.get('x-robots-tag'), null); }
  assert.match(data, /"price":"?3\.99/); assert.match(data, /"inLanguage":\[?.*"en"/);
  // The same address in a language that does not show it: open, with a way to the right one, and not for search.
  assert.equal(await visit('/ja/products/talk-en-03'), 200);
  assert.match(await visitor.locator('meta[name=robots]').getAttribute('content'), /noindex/);
  const map = await sitemaps();
  assert.match(map, /\/en\/products\/talk-en-03</); assert.match(map, /\/ja\/products\/talk-ja-03</); assert.match(map, /coconenne\.net\/products\/talk-ko-01</);
  assert.doesNotMatch(map, /\/ja\/products\/talk-en/); assert.doesNotMatch(map, /\/en\/products\/talk-ja/);
});

test('GOODS-I a new category and a series in it: five volumes, three sets, then a sixth volume; a set that names a missing volume is not offered', async () => {
  await page.goto('/studio/goods');
  const form = page.locator('[data-goods-new]');
  await form.getByLabel('무엇을 만드나요').selectOption('category'); await form.getByLabel('한국어 이름').fill('합성 새 분류'); await form.getByLabel(/^주소 이름/).fill('extra');
  await form.getByRole('button', { name: '초안 만들기' }).click(); await page.waitForURL('**/studio/goods/category/extra');
  await newSeries({ key: 'extra-ko', name: '합성 새 시리즈 일본어', learning: 'ja', explanation: 'ko' });
  const set = async (n, from, count, price) => { await page.getByLabel('Gumroad 주소').nth(n).fill(shopUrl(`extra?variant=set${n}`)); await page.getByLabel('권수', { exact: true }).nth(n).fill(String(count)); await page.getByLabel(/^시작 권 번호/).nth(n).fill(String(from)); const cell = page.getByLabel('가격 (달러)').nth(n); if (n) await cell.fill(price); else await cell.pressSequentially(price, { delay: 60 }); await cell.blur(); assert.equal(await cell.inputValue(), `$${price}`, 'pasted or typed key by key, a price that ends in a zero stays'); };
  await page.getByLabel('상품 분류').selectOption('extra');
  await set(0, 1, 3, '4.80'); await set(1, 4, 3, '4.80'); await set(2, 1, 6, '7.20');
  await page.locator('[data-save-state="saved"]').waitFor();
  const volumes = async (from, count) => { await openImport({ series: 'extra-ko', price: '2.00' }); const files = Array.from({ length: count }, (_, n) => pdf(`Synthetic_Extra_JA_Vol${from + n}.pdf`, 30 + n)); await put([...files, csvOf(files.map((file, n) => [file.name, from + n, `합성 새 시리즈 ${from + n}권`, '시험용 소개.', '', shopUrl(`extra?variant=${from + n}`), '3 4 5']))]); await states('ready', count); await page.getByRole('button', { name: `${count}개를 초안으로 저장` }).click(); await states('done', count); };
  await volumes(1, 5); await publishNew(12); // without the draft that GOODS-F left
  await visit('/books');
  const series = visitor.locator('[data-series="extra-ko"]');
  assert.equal(await series.locator('[data-covers] li').count(), 5); assert.equal(await series.locator('[data-offer-sets] li').count(), 1, 'only the set whose volumes are all on sale');
  assert.match(await series.locator('[data-offer-sets]').innerText(), /1~3권 세트[\s\S]*\$6\.00[\s\S]*\$1\.20 절약 \(20%\)[\s\S]*\$4\.80/);
  assert.match(await visitor.locator('main').innerText(), /합성 새 분류/);
  await volumes(6, 1); await publishNew(2);
  await visit('/books');
  assert.equal(await series.locator('[data-covers] li').count(), 6); assert.equal(await series.locator('[data-offer-sets] li').count(), 3);
  assert.match(await series.locator('[data-offer-sets]').innerText(), /1~6권 세트[\s\S]*\$12\.00[\s\S]*\$4\.80 절약 \(40%\)[\s\S]*\$7\.20/); await series.locator('[data-offer-sets]').scrollIntoViewIfNeeded(); await shot('sets', visitor);
  for (const path of ['/en/books', '/ja/books']) { await visit(path); assert.equal(await visitor.locator('a[href*="extra-ko"]').count(), 0, path); }
  if (!shut) assert.match(await sitemaps(), /\/products\/extra-ko-06</);
});

test('GOODS-J pictures go straight from the public storage to the visitor; drafts and hidden goods are not there; without the storage the page still shows them', async () => {
  const share = async () => { await page.goto('/studio/goods'); await page.waitForFunction(() => !document.querySelector('[data-picture-share="busy"], [data-picture-share="waiting"]') && document.querySelector('[data-goods-board]')); };
  await share();
  const content = JSON.stringify([await publicRows('collection'), await publicRows('item'), await publicRows('pdf')]), used = new Set(content.match(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g)), ids = () => new Set([...stack.gateway.shared.keys()].filter((name) => name.startsWith('media/')).map((name) => name.split('/')[1]));
  assert.deepEqual([...ids()].sort(), [...used].sort(), 'exactly what is public');
  const asked = []; visitor.on('request', (request) => { if (request.resourceType() === 'image') asked.push(request.url()); });
  assert.equal(await visit('/en/products/talk-en-06'), 200); await visitor.waitForLoadState('networkidle');
  assert.ok(asked.some((url) => url.startsWith(`${gatewayUrl}/storage/v1/object/public/shop-pictures/media/`))); assert.ok(!asked.some((url) => url.includes('/api/media/') || url.includes('/_next/image')), asked.join('\n'));
  // Taken back: gone from its public address as well.
  const cover = (await rows(`select content from private.content_versions where kind = 'item' and key = 'talk-en-06' and state = 'published'`))[0].content.shared.cover_media, original = [...stack.gateway.files.keys()].find((name) => name.includes(`${cover}/original.`)).split('/').at(-1), open = async () => (await fetch(`${gatewayUrl}/storage/v1/object/public/shop-pictures/media/${cover}/${original}`)).status; // JPEG from Safari's engine, WebP from the others
  assert.equal(await open(), 200);
  await page.goto('/studio/goods/item/talk-en-06'); await page.getByRole('button', { name: '비공개로 바꾸기…' }).click(); await page.getByRole('button', { name: '상품만 비공개' }).click(); await page.getByRole('button', { name: '다시 보이기' }).waitFor();
  assert.notEqual(await open(), 200);
  await page.getByRole('button', { name: '다시 보이기' }).click(); await page.getByRole('button', { name: '비공개로 바꾸기' }).waitFor(); assert.equal(await open(), 200);
  // A page someone still has open after the product was taken back: the other address asks whether it is public, and does not show it either.
  const stale = await visitor.context().browser().newContext({ baseURL: appUrl }), old = await stale.newPage(); await old.goto('/en/products/talk-en-06'); await old.waitForLoadState('networkidle');
  await page.getByRole('button', { name: '비공개로 바꾸기…' }).click(); await page.getByRole('button', { name: '상품만 비공개' }).click(); await page.getByRole('button', { name: '다시 보이기' }).waitFor();
  const again = await old.evaluate(async ([id, name]) => { const img = document.querySelector('[data-shop-gallery] img'); for (const source of img.parentElement.querySelectorAll('source')) source.remove(); img.srcset = ''; img.src = `${img.src.replace(/\/media\/.*$/, '')}/media/${id}/${name}?`.replace('?', ''); for (let n = 0; n < 100 && !('missing' in img.dataset); n += 1) await new Promise((done) => setTimeout(done, 100)); return { missing: 'missing' in img.dataset, card: img.src.startsWith('data:image/svg+xml'), asked: performance.getEntriesByType('resource').some((one) => new URL(one.name).pathname === `/api/media/${id}/original`) }; }, [cover, original]);
  assert.deepEqual(again, { missing: true, card: true, asked: true }); assert.equal((await fetch(`${appUrl}/api/media/${cover}/original`)).status, 404); await stale.close();
  assert.equal(await visit('/en/products/talk-en-06'), 404);
  await page.getByRole('button', { name: '다시 보이기' }).click(); await page.getByRole('button', { name: '비공개로 바꾸기' }).waitFor(); assert.equal(await open(), 200);
  // The storage does not take a copy away: it is counted as waiting, not as done, and goes with the next round.
  stack.gateway.hooks.before = (method, path) => (method === 'DELETE' && path.includes('shop-pictures') ? 'drop' : null);
  await page.getByRole('button', { name: '비공개로 바꾸기…' }).click(); await page.getByRole('button', { name: '상품만 비공개' }).click(); await page.getByRole('button', { name: '다시 보이기' }).waitFor();
  assert.equal(await open(), 200, 'still there'); assert.ok((await rows(`select (public.media_share_plan(1) ->> 'left')::int as n`))[0].n > 0);
  assert.equal((await fetch(`${appUrl}/api/media/${cover}/original`)).status, 404, 'this site refuses it at once');
  stack.gateway.hooks.before = null; await share(); assert.notEqual(await open(), 200); assert.equal((await rows(`select (public.media_share_plan(1) ->> 'left')::int as n`))[0].n, 0);
  await page.goto('/studio/goods/item/talk-en-06'); await page.getByRole('button', { name: '다시 보이기' }).click(); await page.getByRole('button', { name: '비공개로 바꾸기' }).waitFor(); assert.equal(await open(), 200);
  // The storage does not answer: the same pictures from this site.
  stack.gateway.hooks.before = (method, path) => (path.includes('/public/shop-pictures/') ? 'drop' : null);
  const other = await visitor.context().browser().newContext({ baseURL: appUrl }), tab = await other.newPage(); await tab.goto('/en/products/talk-en-07'); await tab.waitForLoadState('networkidle');
  await tab.locator('[data-shop-gallery] img').evaluateAll(async (list) => { for (const img of list) { img.scrollIntoView({ block: 'center', inline: 'center' }); for (let n = 0; n < 100 && !(img.currentSrc.includes('/api/media/') && img.naturalWidth); n += 1) await new Promise((done) => setTimeout(done, 50)); } });
  const shown = await tab.locator('[data-shop-gallery] img').evaluateAll((list) => list.map((img) => [img.naturalWidth > 0, new URL(img.currentSrc).pathname.startsWith('/api/media/')]));
  assert.ok(shown.length > 3 && shown.every(([seen, twin]) => seen && twin), JSON.stringify(shown));
  stack.gateway.hooks.before = null; await other.close();
});

test('GOODS-H no PDF ever left the browser; file names, fingerprints and pages that were not chosen are nowhere public', async () => {
  for (const [path, { body, type }] of stack.gateway.files) { assert.match(type, /^image\/(webp|jpeg)$/, path); assert.ok(!body.includes('%PDF-'), path); }
  const all = JSON.stringify([await publicRows('collection'), await publicRows('item'), await publicRows('pdf')]);
  for (const secret of ['Synthetic_Korean_EN', 'source_sha256', 'source_name', 'memo']) assert.ok(!all.includes(secret), secret);
  await visit('/en/products/talk-en-04'); assert.ok(!(await visitor.content()).includes('Synthetic_Korean_EN'));
  const used = new Set(all.match(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g)), files = await rows('select id from private.media_files');
  for (const { id } of files) assert.equal(await media(id, '320'), used.has(id) ? 200 : 404, id);
  for (const path of ['content-media/x', 'object/public/content-media/x']) assert.notEqual((await fetch(`${gatewayUrl}/storage/v1/${path}`)).status, 200);
  const anon = await fetch(`${gatewayUrl}/rest/v1/rpc/studio_goods_add`, { method: 'POST', headers: { apikey: stack.keys.anon, 'content-type': 'application/json' }, body: JSON.stringify({ p_rows: [] }) });
  assert.ok([401, 403, 404].includes(anon.status));
  console.log(`Pictures of ${files.length} pages and covers: ${(([...stack.gateway.files.values()].reduce((sum, { body }) => sum + body.length, 0)) / 1024 / 1024).toFixed(2)} MB in all sizes`);
});
