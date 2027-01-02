// Holding the sale back from Studio, seen by visitors (STOP-01 to 06), with real PostgREST and PostgreSQL 17 and stored pages on: free and
// paid products registered in Studio, both stops, an earlier setting, two tabs, and readings that fail while the sale is held back.
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { join } from 'node:path';
import { builtInListings } from '../../lib/commerce/listings.ts';
import { testPdf } from '../support/pdf.mjs';
import { openDesk } from './goods-desk.mjs';
import { appUrl, real } from './stack.mjs';

let desk, stack, page, rows, hooks;
const shopUrl = (name) => `https://example-shop.gumroad.com/l/${name}`, shot = async (name) => { if (process.env.COCONENNE_SHOTS) await page.screenshot({ path: join(process.env.COCONENNE_SHOTS, `${name}.jpg`), type: 'jpeg', quality: 84 }); };
const html = async (path, headers = {}) => { const answer = await fetch(appUrl + path, { headers }); assert.equal(answer.status, 200, path); return answer.text(); };
/** Names of the outside pages a visitor can press or a machine can read on a page, structured data included. */
const links = async (path, headers) => new Set([...(await html(path, headers)).matchAll(/gumroad\.com\/l\/([A-Za-z0-9_-]+)/g)].map((found) => found[1]));
/** A page is made anew at a visit after the change: asked until it says what it should, and how long that took. */
async function until(what, check, ms = 15_000) { const from = Date.now(); for (;;) { if (await check()) return Date.now() - from; if (Date.now() - from > ms) assert.fail(`${what} after ${ms} ms`); await new Promise((next) => setTimeout(next, 100)); } }
const built = ['/books/bimoji-monthly-03', '/en/books/korean-handwriting-03', '/ja/books/korean-handwriting-ja-03', '/products/diary-000043', '/en/products/diary-000043', '/ja/products/diary-000042'];
const samples = ['diary-sample-ko', 'diary-sample-en'].map((id) => builtInListings[id].url.split('/').at(-1));
const open = async () => { await page.goto('/studio/links'); await page.locator('[data-sale-form]').waitFor(); await page.waitForTimeout(300); }, toggle = (name, on = page) => on.locator(`[data-sale-control="${name}"] input`);
const save = async (on = page) => { const form = on.locator('[data-sale-form]'); await form.getByLabel('바뀔 내용을 확인했습니다').check(); await form.getByRole('button', { name: '저장', exact: true }).click(); };
const saved = () => page.locator('[data-sale-controls]').getByRole('status').filter({ hasText: '저장했습니다' }).waitFor();
const settings = async () => (await rows('select data from private.sale_controls order by id desc limit 1'))[0]?.data, kept = async () => Number((await rows('select count(*) n from private.sale_controls'))[0].n);
const back = async (words) => { await open(); const history = page.locator('[data-sale-history]'); if (!(await history.getAttribute('open') === '')) await history.locator('summary').click(); const line = page.locator('[data-sale-row]').nth(1); assert.match(await line.locator('[data-sale-back]').innerText(), words); const before = await kept(); await line.getByLabel('이때의 설정을 다시 씁니다').check(); await line.getByRole('button', { name: '되돌리기' }).click(); await until('the earlier setting', async () => (await kept()) === before + 1); };

before(async () => {
  desk = await openDesk({ appEnv: { COCONENNE_PAGE_CACHE: 'on' } }); ({ stack, page, rows } = desk); hooks = stack.gateway.hooks;
  await desk.newSeries({ key: 'stop-en', name: '중지 시험', learning: 'ko', explanation: 'en', own: 'Stop series' }); await desk.openImport({ series: 'stop-en', price: '3.99' });
  const files = [1, 2, 3].map((n) => ({ name: `Stop_Vol${n}.pdf`, mimeType: 'application/pdf', buffer: testPdf(`Stop_Vol${n}`, 10 + n) }));
  await desk.put([...files, desk.csvOf(files.map((one, at) => [one.name, at + 1, `Stop volume ${at + 1}`, 'TEST ONLY.', at === 0 ? '0' : '', shopUrl(`stop-${at + 1}`), '3 4']))]); await desk.states('ready', 3); await page.getByRole('button', { name: '3개를 초안으로 저장' }).click(); await desk.states('done', 3);
  await page.goto('/studio/goods'); await page.locator('[data-publish-ask]').click(); await page.locator('[data-publish-go]').click(); await page.locator('[data-published]').filter({ hasText: '공개했습니다' }).waitFor();
  const item = (await rows(`select content from private.content_versions where kind = 'item' and key = 'stop-en-01' and state = 'published'`))[0].content.shared; assert.equal(item.free, true, 'an amount of nothing registers a free product');
}, { timeout: 180_000 });
after(() => desk?.close());
afterEach(async (context) => { if (hooks) { hooks.before = null; hooks.after = null; } if (context.passed === false) await page?.screenshot({ path: join(stack.work, `${context.name.slice(0, 7)}.png`), fullPage: true }).catch(() => {}); });

test('STOP-01 the sale held back alone: what is free and registered in Studio stays, in the list, on its page and in the structured data; what is sold goes', async () => {
  const shelf = async () => links('/en/products/stop-en-02'); await until('on sale', async () => (await shelf()).has('stop-2'));
  assert.ok((await links('/en/products/stop-en-01')).has('stop-1')); await open(); await page.getByRole('button', { name: '유료 구매 버튼 전체 중지' }).click();
  assert.equal(await kept(), 0, 'pressing it saves nothing'); assert.deepEqual(await page.locator('[data-sale-changes] li').allInnerTexts(), ['전체 외부 판매 (유료): 끄기']); await shot('stop-paid'); await save(); await saved();
  const took = await until('the sale is held back', async () => !(await shelf()).has('stop-2')); console.log(`held back after ${took} ms`);
  const free = await html('/en/products/stop-en-01'); assert.ok(free.includes('gumroad.com/l/stop-1')); assert.match(free, /"isAccessibleForFree":true/); assert.match(free, /data-offer-state="on_sale"/); assert.ok(!free.includes('l/stop-2'));
  for (const path of built) assert.deepEqual([...await links(path)].filter((name) => !samples.includes(name)), [], path); // the free January samples may stay beside a diary
  const list = await html('/en/books'), card = (n) => new RegExp(`data-product="stop-en-0${n}"[\\s\\S]*?<b>([^<]*)</b>`).exec(list)?.[1]; assert.deepEqual([card(1), card(2)], ['Free', 'Sales paused']);
  // Studio says the same of both.
  await open(); assert.deepEqual(await page.locator('[data-sale-scope] li').evaluateAll((all) => all.map((one) => one.dataset.open)), ['false', 'false', 'false', 'true', 'true']);
  await page.goto('/studio/links?q=stop-en'); const line = (n) => page.locator(`[data-links-row="goods/stop-en-0${n}"]`); await line(1).waitFor(); assert.match(await line(1).innerText(), /판매 중(?!단)/); assert.match(await line(2).innerText(), /일시 판매 중단/);
  // And so do the list of all products and the figure on the first page.
  await page.goto('/studio/catalog?q=stop-en'); const of = (n) => page.locator(`[data-catalog-row="goods/stop-en-0${n}--en"]`); await of(1).waitFor(); assert.match(await of(1).innerText(), /판매 중(?!단)/); assert.match(await of(2).innerText(), /일시 판매 중단/);
  await page.goto('/studio'); const figure = page.locator('[data-stat="판매 중인 상품"]'); await figure.waitFor(); assert.match(await figure.innerText(), /(?<!\d)1개/, 'only the free one is offered');
});

test('STOP-02 the free links alone, and one language alone', async () => {
  await page.setViewportSize({ width: 390, height: 844 }); await open(); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)); for (const box of await page.locator('[data-sale-stops] button').all()) assert.ok((await box.boundingBox()).height >= 44); await page.setViewportSize({ width: 1280, height: 900 });
  await open(); await toggle('all').check(); await toggle('outside_free').uncheck(); await save(); await saved();
  await until('the free link is gone', async () => !(await links('/en/products/stop-en-01')).has('stop-1')); await until('the sale is open', async () => (await links('/en/products/stop-en-02')).has('stop-2')); assert.match(await html('/en/products/stop-en-01'), /data-offer-state="stopped"/);
  await open(); await toggle('outside_free').check(); await toggle('en').uncheck(); await save(); await saved();
  await until('English alone', async () => !(await links('/en/products/stop-en-02')).has('stop-2')); assert.ok((await links('/en/products/stop-en-01')).has('stop-1'), 'free in a language that does not sell');
  assert.equal((await links('/en/books/korean-handwriting-03')).size, 0); for (const path of ['/books/bimoji-monthly-03', '/ja/products/diary-000042']) assert.ok((await links(path)).size > 0, path);
});

test('STOP-03 everything at once is one saved step that keeps the languages; an earlier setting says first what it changes, and a sale that ended does not come back', async () => {
  const before = await kept(); await open(); await page.getByRole('button', { name: '유료 및 무료 배포 버튼 전체 중지' }).click(); assert.equal((await page.locator('[data-sale-changes] li').allInnerTexts()).length, 3); await save(); await saved();
  assert.equal(await kept(), before + 1); assert.deepEqual(await settings().then(({ all, ko, en, ja, free, outside_free }) => ({ all, ko, en, ja, free, outside_free })), { all: false, ko: true, en: false, ja: true, free: false, outside_free: false });
  for (const path of [...built, '/en/products/stop-en-01', '/en/products/stop-en-02', '/diaries', '/free-workbook', '/en', '/', '/ja/books']) await until(path, async () => (await links(path)).size === 0);
  // Ended while everything is shut.
  await page.goto('/studio/goods/pdf/stop-en-02--en'); await page.locator('[data-content-editor] fieldset:not([disabled])').waitFor(); await page.locator('[data-field="shared.sale_state"] select').selectOption('ended'); await page.getByRole('button', { name: '초안 저장' }).click(); await page.locator('[data-save-state=saved]').waitFor();
  await page.getByRole('button', { name: '공개하기…' }).click(); await page.getByRole('button', { name: '지금 공개' }).click(); await page.locator('[data-publish-panel]').waitFor({ state: 'hidden' });
  await back(/전체 외부 판매 \(유료\): 켜기, 무료 교재 받기 \(이 사이트\): 켜기, 외부 무료 상품 연결 \(Gumroad\): 켜기/); assert.equal((await settings()).en, false); await shot('restored');
  await open(); await toggle('en').check(); await save(); await saved(); await until('volume 3 sells again', async () => (await links('/en/products/stop-en-03')).has('stop-3'));
  const ended = await html('/en/products/stop-en-02'); assert.ok(!ended.includes('l/stop-2')); assert.match(ended, /data-offer-state="ended"/); assert.ok((await links(built[0])).size > 0);
});

test('STOP-04 two tabs: the later one is refused and changes nothing; a save that fails is said and nothing is half done', async () => {
  const other = await page.context().newPage(); await open(); await other.goto('/studio/links'); await other.locator('[data-sale-form]').waitFor(); await other.waitForTimeout(300);
  await toggle('ja').uncheck(); await save(); await saved(); const before = await kept();
  await toggle('ko', other).uncheck(); await save(other); await other.locator('[data-sale-form] [role=alert]').waitFor(); assert.equal(await kept(), before); assert.deepEqual([(await settings()).ko, (await settings()).ja], [true, false]); await other.close();
  await open(); await toggle('ja').check(); hooks.before = (method, path) => (path.endsWith('/studio_sale_controls_save') ? { status: 500, body: '{"code":"XX000","message":"TEST ONLY"}' } : undefined); await save(); await page.locator('[data-sale-form] [role=alert]').waitFor(); hooks.before = null; assert.equal(await kept(), before);
  await open(); await toggle('ja').check(); await save(); await saved();
});

test('STOP-05 held back, a reading that fails never opens the sale: not on a kept page, not on one made for the visit, whatever the failure', async () => {
  await open(); await page.getByRole('button', { name: '유료 및 무료 배포 버튼 전체 중지' }).click(); await save(); await saved(); const paths = [built[0], built[3], '/en/products/stop-en-01', '/en/products/stop-en-03']; for (const path of paths) await until(path, async () => (await links(path)).size === 0);
  const failures = { 'no answer': 'drop', error: { status: 500, body: '{"code":"XX000","message":"TEST ONLY"}' }, 'a page in place of data': { status: 200, type: 'text/html', body: '<html>TEST ONLY</html>' }, malformed: { status: 200, body: '{"all":true}' }, ...(real ? { 'functions still loading': { status: 404, body: '{"code":"PGRST202","message":"TEST ONLY"}' } } : {}) };
  for (const [name, answer] of Object.entries(failures)) {
    hooks.before = (method, path) => (path.endsWith('/rpc/sale_controls') ? answer : undefined);
    await page.goto('/studio/settings/site'); await page.getByRole('button', { name: /새로고침/ }).first().click().catch(() => {}); await page.waitForTimeout(500);
    for (const path of paths) for (const query of ['', '?fresh=1']) { const response = await fetch(appUrl + path + query); assert.doesNotMatch(await response.text(), /gumroad\.com\/l\//, `${name}: ${path}${query}`); }
  }
  hooks.before = null; await until('back to what was saved', async () => (await links(paths[0])).size === 0); await back(/켜기/); await until('on sale again', async () => (await links(paths[0])).size > 0);
});

test('STOP-06 판매 준비: the Japanese site as it is, in the same words as 언어 관리, “확인 불가” when it cannot be read; stops, work to do and things that do not apply are told apart', async () => {
  const feature = (name) => page.locator(`[data-feature="${name}"]`), kind = (key) => page.locator(`[data-open-row="${key}"]`).getAttribute('data-kind'), look = async () => { await page.goto('/studio/settings/readiness'); await page.locator('[data-open-summary]').waitFor(); };
  await look(); assert.match(await feature('일본어 사이트').innerText(), /공개/); assert.deepEqual([await feature('일본어 사이트').getAttribute('data-state'), await feature('영어 사이트').getAttribute('data-state')], ['running', 'running']); assert.deepEqual([await kind('sale'), await kind('sale-ja'), await kind('outside-free')], ['done', 'done', 'done']); await shot('readiness');
  for (const width of [390, 1280]) { await page.setViewportSize({ width, height: 900 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), String(width)); if (width === 390) { await shot('readiness-390'); const low = await page.locator('[data-open-row] a').evaluateAll((all) => all.filter((one) => one.getBoundingClientRect().height < 44).length); assert.equal(low, 0, 'a thumb can press every link'); } }
  await rows(`update private.storefront_locales set published = false where locale = 'ja'`); await look(); assert.equal(await feature('일본어 사이트').getAttribute('data-state'), 'off'); assert.match(await feature('일본어 사이트').innerText(), /비공개/); assert.equal(await kind('sale-ja'), 'none'); await rows(`update private.storefront_locales set published = true where locale = 'ja'`);
  hooks.before = (method, path) => (path.endsWith('/studio_storefront_locales') || path.endsWith('/studio_sale_controls') ? { status: 500, body: '{"code":"XX000","message":"TEST ONLY"}' } : undefined); await look(); assert.match(await feature('일본어 사이트').innerText(), /확인 불가/); assert.deepEqual([await kind('sale'), await kind('sale-ja')], ['unknown', 'unknown']); hooks.before = null;
  await open(); await toggle('ja').uncheck(); await save(); await saved(); await look(); assert.deepEqual([await kind('sale'), await kind('sale-ko'), await kind('sale-ja')], ['done', 'done', 'block']); await open(); await toggle('ja').check(); await save(); await saved();
});
