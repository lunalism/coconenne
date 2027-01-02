// The new Studio (REG-S-01 to 18) with real Auth, PostgREST and PostgreSQL 17: one screen registers one book or many, a draft can be taken up
// again, only what was chosen goes public, a failure says what is stored, and nothing stands crooked. Synthetic PDFs and addresses only.
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bookPdf, testPdf } from '../support/pdf.mjs';
import { openDesk } from './goods-desk.mjs';
import { appUrl, gatewayUrl } from './stack.mjs';

let desk, stack, page, rows, hooks;
const shopUrl = (name) => `https://example-shop.gumroad.com/l/${name}`, shot = async (name) => { if (process.env.COCONENNE_SHOTS) await page.screenshot({ path: join(process.env.COCONENNE_SHOTS, `${name}.jpg`), type: 'jpeg', quality: 84, fullPage: true }); };
const file = (name, pages = 5, text = name) => ({ name, mimeType: 'application/pdf', buffer: testPdf(text, pages) }), status = async (path) => (await fetch(appUrl + path, { redirect: 'manual' })).status;
const versions = async (kind, key) => (await rows(`select count(*)::int as n from private.content_versions where kind = $1 and key like $2`, [kind, key]))[0].n;
const publicKeys = async (key) => (await rows(`select i.kind || '/' || i.key as name from private.content_items i cross join lateral private.content_current(i.kind, i.key) v where v.id is not null and i.shown = 'shown' and i.key like $1 order by 1`, [key])).map(({ name }) => name);
const media = async () => (await rows(`select count(*)::int as n from private.media_files`))[0].n;
const field = (id) => page.locator(`[data-field="${id}"]`).first(), input = (id) => page.locator(`input[data-field="${id}"], textarea[data-field="${id}"], select[data-field="${id}"]`).first();
const step = (n) => page.getByRole('navigation', { name: '등록 단계' }).getByRole('button').nth(n).click(), mode = (name) => page.getByRole('group', { name: '편집 방식' }).getByRole('button', { name }).click();
const save = () => page.getByRole('button', { name: /^초안( \d+개)? 저장$/ }).click(), state = (text) => page.locator('[data-register-state]').filter({ hasText: text }).waitFor({ timeout: 60_000 });
const start = async () => { await page.goto('/studio/register'); await page.locator('[data-register="start"]').waitFor(); const old = page.getByRole('button', { name: '이 기록 지우기' }); if (await old.isVisible().catch(() => false)) await old.click(); };
const put = (files) => page.locator('[data-drop] input').first().setInputFiles(files);
const tableState = (name, n) => page.waitForFunction(([s, count]) => document.querySelectorAll(`[data-register-row][data-state="${s}"]`).length === count, [name, n], { timeout: 90_000 });

const ask = (name, args) => fetch(`${gatewayUrl}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: stack.keys.anon, 'content-type': 'application/json' }, body: JSON.stringify(args) });
/** Everything a visitor can get: the pages as HTML and as the data of a navigation, and every kind the public function answers. */
const open = async (paths) => (await Promise.all([...paths.flatMap((path) => [fetch(appUrl + path), fetch(appUrl + path, { headers: { RSC: '1' } })]), ...['category', 'collection', 'item', 'pdf', 'product', 'site', 'home'].map((kind) => ask('content_public', { p_kind: kind }))]).then((all) => Promise.all(all.map((one) => { assert.equal(one.status, 200, one.url); return one.text(); })))).join('\n');
const nothingInner = (text) => { for (const word of ['booth', '61234', '7654321', 'sale_seen', 'source_name', 'source_sha256', 'Sample_One', '"memo"', '"checked"']) assert.ok(!text.toLowerCase().includes(word.toLowerCase()), `a visitor gets “${word}”`); };
const sentPdf = [];

before(async () => { desk = await openDesk(); ({ stack, page, rows } = desk); hooks = stack.gateway.hooks; page.on('request', (one) => { if (one.postDataBuffer()?.includes('%PDF')) sentPdf.push(one.url()); }); page.on('pageerror', (error) => console.log('pageerror', error.message)); }, { timeout: 120_000 });
after(() => desk?.close());
afterEach(async (context) => { await page?.unrouteAll({ behavior: 'ignoreErrors' }); if (hooks) { hooks.before = null; hooks.after = null; } if (context.passed === false) { await page?.screenshot({ path: join(stack.work, `${context.name.slice(0, 8)}.png`), fullPage: true }).catch(() => {}); } });

test('REG-S-01 one book: five pages, pages 2 and 3, saved, left, opened again the same in all four ways of editing', async () => {
  await start(); await put([file('Sample_One.pdf')]); await page.locator('[data-register="steps"]').waitFor();
  await input('row.key').fill('sample-one'); await input('item.title').fill('시험 교재'); await input('item.category').selectOption({ index: 1 }); await input('item.learning').selectOption('ko'); await input('item.explanation').selectOption('en');
  await step(1); await page.getByRole('group', { name: '쓰는 언어' }).getByRole('button', { name: /영어/ }).click(); await input('item.summary').fill('TEST ONLY introduction.');
  await step(0); await page.getByRole('group', { name: '쓰는 언어' }).getByRole('button', { name: /영어/ }).click(); await input('item.title').fill('Test book');
  await step(2); await page.locator('[data-page-row="2"]').waitFor(); await page.getByRole('button', { name: '4쪽 빼기' }).click().catch(() => {});
  assert.deepEqual(await page.locator('[data-page-row]').evaluateAll((all) => all.map((one) => one.dataset.pageRow)), ['2', '3']);
  await step(3); await input('row.language').selectOption('en');
  await step(4); await input('pdf.sale_state').selectOption('on_sale'); await input('pdf.price_minor').fill('3.99'); await input('pdf.sale_url').fill(shopUrl('sample-one')); await input('pdf.booth_price').fill('61234'); await input('pdf.booth_url').fill('https://example-shop.booth.pm/items/7654321');
  await step(6); for (const name of ['original_ok', 'licence_ok', 'sale_ok']) await page.locator(`input[data-field="pdf.${name}"]`).check();
  await save(); await state('모두 저장됨'); assert.match(await page.locator('[data-row-state="saved"]').innerText(), /서버에서 다시 읽어 확인했습니다/);
  assert.equal(await versions('item', 'sample-one'), 1); assert.equal(await versions('pdf', 'sample-one--en'), 1); assert.deepEqual(await publicKeys('sample-one%'), []); assert.equal(await status('/en/products/sample-one'), 404);
  assert.ok(stack.gateway.log.every((line) => !/\.pdf/i.test(line)), 'no PDF was sent');
  await page.goto('/studio/catalog?q=sample-one'); await page.locator('[data-catalog-row="goods/sample-one--en"]').click(); await page.waitForURL('**/studio/register?edit=sample-one--en');
  await page.locator('[data-register]').waitFor(); await state('모두 저장됨');
  for (const way of ['전체 편집', '단계별']) { await mode(way); if (way === '단계별') await step(0); assert.equal(await input('item.title').inputValue(), 'Test book', way); }
  await mode('표 형식'); assert.equal(await input('pdf.price_minor').inputValue(), '3.99'); await shot('register-table-one');
  await mode('집중 편집'); await page.getByLabel('집중할 항목').selectOption('1'); assert.equal(await input('item.summary').inputValue(), 'TEST ONLY introduction.'); await page.keyboard.press('Escape'); await page.locator('[data-register="table"]').waitFor();
});

test('REG-S-02 published from there alone, beside five other drafts that stay drafts; then hidden and shown again', async () => {
  await rows(`select 1`); await desk.newSeries({ key: 'other', name: '다른 초안', learning: 'ko', explanation: 'en', own: 'Other' });
  await start(); await put(Array.from({ length: 5 }, (_, at) => file(`Other_Vol${at + 1}.pdf`, 6 + at))); await tableState('ready', 5); await save(); await tableState('saved', 5);
  assert.equal(await versions('item', 'other-0%'), 5);
  await page.goto('/studio/register?edit=sample-one--en'); await page.locator('[data-register]').waitFor(); await mode('단계별'); await step(7); await shot('register-review');
  await page.getByRole('button', { name: '이 상품 공개 확인하기' }).click(); await page.waitForURL('**/studio/goods'); await page.locator('[data-just-made]').waitFor();
  assert.deepEqual((await page.locator('[data-goods]:has(input:checked)').evaluateAll((list) => list.map((one) => one.dataset.goods))).sort(), ['item/sample-one', 'pdf/sample-one--en']);
  await page.locator(`[data-publish-ask="2"]`).click(); await page.waitForLoadState('networkidle'); await page.locator(`[data-publish-go="2"]`).click(); await page.locator(`[data-published="2"]`).filter({ hasText: '공개했습니다' }).waitFor();
  assert.deepEqual(await publicKeys('sample-one%'), ['item/sample-one', 'pdf/sample-one--en']); assert.deepEqual(await publicKeys('other%'), []);
  const visitor = desk.visitor; assert.equal((await visitor.goto('/en/products/sample-one')).status(), 200); assert.match(await visitor.locator('main').innerText(), /Test book[\s\S]*3\.99/); assert.equal(await visitor.locator(`a[href^="${shopUrl('sample-one')}"]`).first().isVisible(), true);
  assert.equal(await status('/en/products/other-01'), 404);
  // What the operator noted for himself is stored, and is in nothing that is sent to a visitor.
  const [{ checked }] = await rows(`select content->'checked' as checked from private.content_versions where kind = 'pdf' and key = 'sample-one--en' and state = 'published'`); assert.equal(checked.booth_price, 61234); assert.equal(checked.booth_url, 'https://example-shop.booth.pm/items/7654321'); assert.match(checked.sale_seen, /^\d{4}-\d\d-\d\d$/);
  const sent = await open(['/en/products/sample-one', '/en/books', '/en', '/ja/books', '/books', '/sitemap.xml']); assert.match(sent, /Test book/); nothingInner(sent);
  await page.goto('/studio/goods/item/sample-one'); await page.getByRole('button', { name: '비공개로 바꾸기…' }).click(); await page.getByRole('button', { name: '상품만 비공개' }).click();
  await page.waitForFunction(async () => (await fetch('/en/products/sample-one')).status === 404, null, { timeout: 20_000, polling: 500 });
  await page.reload(); await page.getByRole('button', { name: '다시 보이기' }).click(); await page.waitForFunction(async () => (await fetch('/en/products/sample-one')).status === 200, null, { timeout: 20_000, polling: 500 });
  // The editor looks at the visitor's page and may load itself anew: the next test starts from an empty page, after that.
  await page.getByRole('button', { name: '비공개로 바꾸기' }).waitFor(); await page.waitForTimeout(1500); await page.goto('about:blank').catch(() => page.goto('about:blank'));
});

test('REG-S-03 the answer to saving is lost: what is stored is read and told; pressed again nothing is made twice', async () => {
  await start(); await put([file('Lost.pdf', 7)]); await page.locator('[data-register="steps"]').waitFor(); await state('저장 안 됨'); await input('row.key').fill('lost-one'); await input('item.title').fill('답을 잃은 교재');
  // Neither its name nor its pages tell the language: it is asked for, not taken for Korean.
  await page.locator('[data-ask="language"]').waitFor(); await save(); await page.locator('[data-row-state="failed"]').filter({ hasText: 'PDF 언어를 골라 주세요' }).waitFor(); assert.equal(await versions('item', 'lost-one'), 0);
  await page.locator('[data-ask="language"]').getByRole('button', { name: '한국어' }).click(); assert.equal(await page.locator('[data-ask]').count(), 0);
  let lost = 0; await page.route('**/studio/register*', async (route) => { if (route.request().method() === 'POST' && (route.request().postData() ?? '').includes('"kind":"item"') && !lost) { lost += 1; await route.fetch(); return route.abort(); } return route.continue(); });
  await save(); await state('모두 저장됨'); assert.equal(lost, 1); assert.equal(await versions('item', 'lost-one'), 1); assert.equal(await versions('pdf', 'lost-one--ko'), 1);
  const pictures = await media(); await page.unrouteAll({ behavior: 'ignoreErrors' });
  // Now the line is cut before anything arrives: nothing is stored, and that is what it says; the next press stores it once.
  await input('item.title').fill('고친 이름'); await page.route('**/studio/register*', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue())); await save(); await state('확인 불가'); assert.match(await page.locator('[data-row-state="unsure"]').innerText(), /저장되었는지 확인하지 못했습니다/);
  await page.unrouteAll({ behavior: 'ignoreErrors' }); await page.getByRole('button', { name: '서버에서 결과 확인' }).click(); await page.locator('[data-row-state="failed"]').filter({ hasText: '저장되지 않았습니다' }).waitFor(); assert.equal(await input('item.title').inputValue(), '고친 이름', 'the words are still there');
  await save(); await state('모두 저장됨'); assert.equal(await media(), pictures, 'no picture was sent twice'); const [{ title }] = await rows(`select content->'ko'->>'title' as title from private.content_versions where kind = 'item' and key = 'lost-one'`); assert.equal(title, '고친 이름');
});

test('REG-S-04 two windows: the later one is told, its words stay, and the earlier save is not written over', async () => {
  await page.goto('/studio/register?edit=lost-one--ko'); await page.locator('[data-register]').waitFor(); await mode('단계별');
  const other = await page.context().newPage(); await other.goto('/studio/register?edit=lost-one--ko'); await other.locator('input[data-field="item.title"]').fill('다른 창의 이름'); await other.getByRole('button', { name: '초안 저장' }).click(); await other.locator('[data-row-state="saved"]').waitFor(); await other.close();
  await input('item.title').fill('늦은 이름'); await save(); await page.locator('[data-row-state="failed"]').filter({ hasText: '덮어쓰지 않았습니다' }).waitFor(); assert.equal(await input('item.title').inputValue(), '늦은 이름');
  const [{ title }] = await rows(`select content->'ko'->>'title' as title from private.content_versions where kind = 'item' and key = 'lost-one' order by updated_at desc limit 1`); assert.equal(title, '다른 창의 이름');
});

test('REG-S-05 the same file again is not registered twice, a broken one is left out, and the rest is saved', async () => {
  await start(); await put([file('Lost.pdf', 7), { name: 'Broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') }, file('Fine.pdf', 8)]);
  await tableState('known', 1); await tableState('broken', 1); await tableState('ready', 1); await shot('register-table-mixed');
  assert.match(await page.locator('[data-register-row][data-state="known"]').innerText(), /이미 lost-one--ko/); const before = await versions('pdf', '%');
  await page.locator('[data-register-row][data-state="ready"] [data-ask="language"]').getByRole('button', { name: '한국어' }).click(); await save(); await tableState('saved', 1); assert.equal(await versions('pdf', '%'), before + 1); assert.equal(await versions('pdf', 'broken%'), 0);
});

test('REG-S-06 words that were not saved are offered again after the window was closed', async () => {
  await start(); await page.getByRole('button', { name: '파일 없이 직접 입력' }).click(); await input('item.title').fill('쓰다 만 상품'); await page.waitForFunction(() => (localStorage.getItem('cn-register') ?? '').includes('쓰다 만 상품'));
  page.once('dialog', (dialog) => dialog.accept()); await page.goto('/studio/register'); await page.locator('[data-register-left]').getByRole('button', { name: '이어 쓰기' }).click(); assert.equal(await input('item.title').inputValue(), '쓰다 만 상품');
  page.once('dialog', (dialog) => dialog.accept()); await start();
});

test('REG-S-07 a copy takes the words and asks for its own address, file and sale', async () => {
  await page.goto('/studio/register?copy=sample-one--en'); await page.locator('[data-register]').waitFor(); await mode('전체 편집'); await page.getByRole('group', { name: '쓰는 언어' }).first().getByRole('button', { name: /영어/ }).click();
  assert.equal(await input('item.title').inputValue(), 'Test book'); assert.equal(await input('row.key').inputValue(), ''); assert.equal(await input('pdf.sale_url').inputValue(), ''); assert.equal(await page.locator('input[data-field="pdf.sale_ok"]').isChecked(), false);
  assert.deepEqual(await publicKeys('sample-one%'), ['item/sample-one', 'pdf/sample-one--en']);
});

test('REG-S-08 the list counts every product once, keeps its filters, and the dashboard says the same number', async () => {
  await page.goto('/studio/catalog?state=draft'); const shown = Number(await page.locator('[data-catalog-count]').innerText()); assert.ok(shown >= 7);
  await page.getByLabel('필터 이름').fill('초안 모음'); await page.getByRole('button', { name: '필터 저장' }).click(); await page.goto('/studio'); await page.locator('[data-saved-count="초안 모음"]').waitFor(); assert.equal(await page.locator('[data-saved-count="초안 모음"]').innerText(), `${shown}개`);
  await page.locator('[data-stat="구매 링크 클릭"]').filter({ hasText: '미수집' }).waitFor(); await shot('dashboard');
  await page.goto('/studio/catalog'); const ids = await page.locator('[data-catalog-row]').evaluateAll((all) => all.map((one) => one.dataset.catalogRow)); assert.equal(new Set(ids).size, ids.length); await shot('catalog');
  await page.keyboard.press('ControlOrMeta+k'); const find = page.getByRole('dialog', { name: '메뉴와 상품 검색' }); await find.getByLabel('찾을 말').fill('Test book'); await find.getByRole('button', { name: /시험 교재/ }).first().click(); await page.waitForURL('**/studio/register?edit=sample-one--en');
});

test('REG-S-10 a whole folder: only the book and what belongs to it is read, its own information fills the draft, nothing is published', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'cn-folder-')); await mkdir(join(folder, 'Source'));
  const info = { schemaVersion: 1, file: 'Product.pdf', series: 'other', volume: 7, productType: 'workbook', title: 'Folder book 7', learningLanguage: 'ko', explanationLanguage: 'en', previewPages: [2, 3, 99] };
  await Promise.all([writeFile(join(folder, 'Product.pdf'), testPdf('Folder book', 5)), writeFile(join(folder, 'product.json'), JSON.stringify(info)), writeFile(join(folder, 'Description_EN.txt'), 'TEST ONLY folder introduction.'), writeFile(join(folder, 'Source', 'Old.pdf'), testPdf('Old', 3)), writeFile(join(folder, 'all.zip'), 'zip')]);
  await start(); const before = await versions('item', '%'); await page.locator('[data-folder] input').setInputFiles(folder); await page.locator('[data-page-row="3"]').waitFor({ state: 'attached' }).catch(() => {}); await state('저장 안 됨 1개');
  await mode('단계별'); await step(0); assert.equal(await input('row.key').inputValue(), 'other-07'); assert.equal(await input('item.title').inputValue(), 'Folder book 7'); await step(1); assert.equal(await input('item.summary').inputValue(), 'TEST ONLY folder introduction.'); await step(3); assert.equal(await input('row.language').inputValue(), 'en');
  await step(2); assert.deepEqual(await page.locator('[data-page-row]').evaluateAll((all) => all.map((one) => one.dataset.pageRow)), ['2', '3']); assert.match(await page.locator('[data-register]').innerText(), /99쪽은 이 파일에 없어/); assert.match(await page.locator('[data-register]').innerText(), /등록에 쓰지 않은 파일 2개/);
  await save(); await state('모두 저장됨'); assert.equal(await versions('item', '%'), before + 1); assert.deepEqual(await publicKeys('other%'), []);
});

test('REG-S-11 the sheet: cells pasted from a spreadsheet, one price for the chosen rows, and back again', async () => {
  await start(); await put([file('Sheet_A.pdf', 9), file('Sheet_B.pdf', 10)]); await tableState('ready', 2);
  const cell = (row, name) => page.locator('[data-register-row]').nth(row).locator(`[data-field="${name}"]`).first(), price = (row) => page.locator('[data-register-row]').nth(row).locator('input[data-field="pdf.price_minor"]');
  await page.locator('[data-register-row]').nth(0).locator('input[data-field="item.title"]').evaluate((one) => { const data = new DataTransfer(); data.setData('text/plain', '첫째\t영어\t$4.50\n둘째\t일본어\t0\n'); one.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); });
  assert.equal(await price(0).inputValue(), '4.50'); assert.equal(await price(1).inputValue(), '0'); assert.equal(await page.locator('[data-register-row]').nth(1).locator('select[data-field="row.language"]').inputValue(), 'ja'); assert.ok(await cell(1, 'item.title').isVisible());
  await page.getByLabel('모두 선택').check(); await page.getByLabel('바꿀 가격 (USD)').fill('5.99'); await page.getByRole('button', { name: '선택한 2개 가격 바꾸기' }).click(); assert.equal(await price(1).inputValue(), '5.99');
  await page.getByRole('button', { name: '실행 취소' }).click(); assert.equal(await price(0).inputValue(), '4.50'); assert.equal(await price(1).inputValue(), '0');
});

test('REG-S-12 parts of the dashboard are moved and hidden with the keyboard, kept after a reload, left alone by “취소”', async () => {
  page.once('dialog', (dialog) => dialog.accept()); await page.goto('/studio'); const order = () => page.locator('[data-widget]').evaluateAll((all) => all.map((one) => one.dataset.widget)); const before = await order();
  await page.getByRole('button', { name: '화면 편집' }).click(); await page.getByRole('button', { name: '주요 숫자 뒤로' }).focus(); await page.keyboard.press('Enter'); await page.getByRole('button', { name: '취소' }).click(); assert.deepEqual(await order(), before);
  await page.getByRole('button', { name: '화면 편집' }).click(); await page.getByRole('button', { name: '주요 숫자 뒤로' }).focus(); await page.keyboard.press('Enter'); await page.getByRole('group', { name: '변경 기록 위젯' }).getByRole('button', { name: '숨기기' }).click(); await page.getByRole('button', { name: '저장', exact: true }).click();
  await page.reload(); await page.waitForFunction(() => document.querySelector('[data-widget]')?.dataset.widget === 'visits'); assert.ok(!(await order()).includes('works'));
  await page.getByRole('button', { name: '화면 편집' }).click(); await page.getByRole('button', { name: '기본으로' }).click(); await page.getByRole('button', { name: '저장', exact: true }).click(); assert.deepEqual(await order(), before);
});

test('REG-S-13 nothing can be typed before the page listens, so no words are lost while it says that all is saved', async () => {
  let open; const held = new Promise((done) => { open = done; }); await page.route('**/_next/static/**/*.js*', async (route) => { await held; return route.continue(); });
  await page.goto('/studio/register?edit=sample-one--en', { waitUntil: 'commit' }); await input('item.title').waitFor(); assert.equal(await input('item.title').isDisabled(), true); open();
  await input('item.title').fill('이제 들립니다'); await state('저장 안 됨 1개'); await page.unrouteAll({ behavior: 'ignoreErrors' }); page.once('dialog', (dialog) => dialog.accept()); await start();
});

test('REG-S-14 the earlier editor and the new screen keep what the other one wrote, also in an earlier version taken back', async () => {
  const now = async () => (await rows(`select content from private.content_versions where kind = 'pdf' and key = 'sample-one--en' order by created_at desc limit 1`))[0].content, before = await now();
  const editor = page.locator('[data-content-editor="pdf"]'), stored = () => page.locator('[data-save-state="saved"]').filter({ hasText: '초안 저장' }).waitFor({ timeout: 20_000 });
  await page.goto('/studio/goods/pdf/sample-one--en'); await editor.locator('fieldset:not([disabled])').waitFor(); assert.equal(await editor.getByLabel('BOOTH 상품 주소').inputValue(), before.checked.booth_url);
  await editor.getByLabel(/^메모/).fill('TEST ONLY note'); await stored(); let after = await now(); assert.equal(after.shared.memo, 'TEST ONLY note'); for (const name of ['booth_url', 'booth_price', 'sale_seen']) assert.deepEqual(after.checked[name], before.checked[name], name);
  await page.goto('/studio/register?edit=sample-one--en'); await page.locator('[data-register]').waitFor(); await mode('단계별'); await step(4); await input('pdf.booth_price').fill('61235'); await save(); await state('모두 저장됨');
  after = await now(); assert.equal(after.checked.booth_price, 61235); assert.equal(after.shared.memo, 'TEST ONLY note'); assert.deepEqual(after.shared, { ...before.shared, memo: 'TEST ONLY note' });
  await page.goto('/studio/goods/pdf/sample-one--en'); await editor.locator('fieldset:not([disabled])').waitFor(); await page.getByRole('button', { name: '초안 버리기…' }).click(); await page.getByRole('button', { name: '초안 버리기', exact: true }).click(); await page.getByRole('button', { name: '초안 버리기…' }).waitFor({ state: 'detached' });
  await page.getByRole('button', { name: /^이전 버전/ }).click(); await page.locator('summary').filter({ hasText: '공개' }).first().click(); await page.getByRole('button', { name: '이 버전을 새 초안으로' }).locator('visible=true').first().click(); await page.getByRole('button', { name: '초안 버리기…' }).waitFor(); assert.deepEqual(await now(), before);
  await page.getByRole('button', { name: '초안 버리기…' }).click(); await page.getByRole('button', { name: '초안 버리기', exact: true }).click(); await page.getByRole('button', { name: '초안 버리기…' }).waitFor({ state: 'detached' }); await page.goto('about:blank').catch(() => page.goto('about:blank'));
});

test('REG-S-15 a new book explained in Japanese: on the Japanese pages alone, with its price and sales address; no draft and no PDF leaves', async () => {
  await start(); await put([file('Nihongo.pdf', 6)]); await page.locator('[data-register="steps"]').waitFor(); const speak = (name) => page.getByRole('group', { name: '쓰는 언어' }).getByRole('button', { name }).click();
  await input('row.key').fill('sample-ja'); await input('item.category').selectOption({ index: 1 }); await input('item.learning').selectOption('ko'); await input('item.explanation').selectOption('ja'); await input('item.title').fill('일본어 해설 시험 교재'); await speak(/일본어/); await input('item.title').fill('テスト教材');
  await step(1); await speak(/일본어/); await input('item.summary').fill('テスト専用の紹介文です。'); await step(3); await input('row.language').selectOption('ja'); await step(4); await input('pdf.sale_state').selectOption('on_sale'); await input('pdf.price_minor').fill('4.50'); await input('pdf.sale_url').fill(shopUrl('sample-ja'));
  await step(6); for (const name of ['original_ok', 'licence_ok', 'sale_ok']) await page.locator(`input[data-field="pdf.${name}"]`).check(); await save(); await state('모두 저장됨'); assert.equal(await status('/ja/products/sample-ja'), 404);
  await step(7); await page.getByRole('button', { name: '이 상품 공개 확인하기' }).click(); await page.waitForURL('**/studio/goods'); await page.locator(`[data-publish-ask="2"]`).click(); await page.locator(`[data-publish-go="2"]`).click(); await page.locator(`[data-published="2"]`).filter({ hasText: '공개했습니다' }).waitFor();
  const visitor = desk.visitor; assert.equal((await visitor.goto('/ja/products/sample-ja')).status(), 200); const text = await visitor.locator('main').innerText(); assert.match(text, /テスト教材/); assert.match(text, /テスト専用の紹介文です。/); assert.match(text, /4\.50/); assert.doesNotMatch(text, /[가-힣]/); assert.equal(await visitor.locator('html').getAttribute('lang'), 'ja');
  assert.equal(await visitor.locator(`a[href^="${shopUrl('sample-ja')}"]`).first().isVisible(), true); if (process.env.COCONENNE_SHOTS) await visitor.screenshot({ path: join(process.env.COCONENNE_SHOTS, 'customer-ja.jpg'), type: 'jpeg', quality: 84, fullPage: true });
  const shelf = async (path) => (await fetch(appUrl + path)).text(); assert.match(await shelf('/ja/books'), /products\/sample-ja/); assert.doesNotMatch(await shelf('/en/books'), /products\/sample-ja/); assert.doesNotMatch(await shelf('/books'), /products\/sample-ja/);
  assert.deepEqual(await publicKeys('other%'), []); assert.deepEqual(await publicKeys('lost%'), []); for (const path of ['/en/products/other-01', '/products/lost-one', '/products/fine']) assert.equal(await status(path), 404, path);
  const sent = await open(['/ja/products/sample-ja', '/ja/books', '/en/books', '/books']); nothingInner(sent); for (const draft of ['other-01', 'lost-one', '다른 창의 이름']) assert.ok(!sent.includes(draft), draft);
  for (const [name, args] of [['studio_content', { p_kind: 'pdf' }], ['studio_content_history', { p_kind: 'pdf', p_key: 'sample-ja--ja' }]]) assert.ok((await ask(name, args)).status >= 400, name);
  assert.deepEqual(sentPdf, []); assert.ok(stack.gateway.log.every((line) => !/\.pdf/i.test(line)));
});

test('REG-S-09 no crooked row and no sideways scrolling on a desk, a laptop, a tablet and a phone', async () => {
  const problems = [];
  for (const [width, height] of [[1600, 1000], [1280, 800], [820, 1180], [390, 844]]) {
    await page.setViewportSize({ width, height });
    for (const path of ['/studio', '/studio/catalog', '/studio/register', '/studio/pricing', '/studio/register?edit=sample-one--en', '/studio/goods', '/studio/links', '/studio/media', '/studio/settings/site']) {
      await page.goto(path); await page.locator('h1').first().waitFor(); const ways = path.includes('edit=') ? ['단계별', '전체 편집', '표 형식', '집중 편집'] : [''];
      for (const way of ways) {
        if (way) { await mode(way); await page.waitForTimeout(80); }
        const found = await page.evaluate((phone) => {
          const out = [], wide = document.documentElement.scrollWidth - innerWidth; if (wide > 0) out.push(`scrolls sideways by ${wide}`);
          const boxes = [...document.querySelectorAll('[data-studio-frame] [data-step] input:not([type=checkbox]), [data-studio-frame] [data-step] select, [data-pricing] input, [data-pricing] select')].filter((one) => one.offsetParent).map((one) => ({ one, box: one.getBoundingClientRect(), grid: one.closest('article, section') }));
          for (const a of boxes) for (const b of boxes) if (a.one !== b.one && a.grid === b.grid && a.box.left < b.box.left && Math.abs(a.box.top - b.box.top) < 40 && Math.abs(a.box.top - b.box.top) > 1) out.push(`crooked ${a.one.dataset.field ?? a.one.id} ${b.one.dataset.field ?? b.one.id} by ${Math.round(Math.abs(a.box.top - b.box.top))}`);
          for (const one of document.querySelectorAll('[data-studio-frame] *')) if (one.childNodes.length && [...one.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim()) && one.offsetParent && parseFloat(getComputedStyle(one).fontSize) < 11.99) { out.push(`small text “${one.textContent.trim().slice(0, 20)}”`); break; }
          if (phone) for (const one of document.querySelectorAll('[data-register] button, [data-register] select, [data-register] input:not([type=checkbox]):not([type=file])')) { const box = one.getBoundingClientRect(); if (one.offsetParent && box.height > 0 && box.height < 43.5) { out.push(`low control “${(one.textContent || one.getAttribute('aria-label') || one.dataset.field || '').slice(0, 20)}” ${Math.round(box.height)}`); } }
          return [...new Set(out)];
        }, width < 500);
        for (const one of found) problems.push(`${width} ${path} ${way}: ${one}`); if (path !== '/studio/links') await shot(`w${width}${path.replace(/\W+/g, '-')}${way ? `-${ways.indexOf(way)}` : ''}`);
        if (way === '집중 편집') await page.keyboard.press('Escape');
      }
    }
  }
  assert.deepEqual(problems, []);
});

// The list as it is seen: what is asked for, how much of it, and where one stands.
const seen = () => page.evaluate(() => { const of = (label) => [...document.querySelectorAll('[data-catalog] label')].find((one) => one.textContent.trim() === label)?.control?.value, on = document.activeElement; return { address: location.pathname + location.search, q: of('찾기'), type: of('종류'), state: of('공개 상태'), sale: of('판매'), lang: of('PDF 언어'), sort: of('정렬'), view: [...document.querySelectorAll('[data-catalog] [aria-label="보기 방식"] button')].find((one) => one.getAttribute('aria-pressed') === 'true')?.textContent, lines: document.querySelectorAll('[data-catalog-row]').length, top: Math.round(scrollY), on: on?.dataset.catalogRow ?? '', inView: on?.dataset.catalogRow ? on.getBoundingClientRect().bottom > 0 && on.getBoundingClientRect().top < innerHeight : null }; });
const line = (id) => page.locator(`[data-catalog-row="${id}"]`), choose = (label, value) => page.locator('[data-catalog]').getByLabel(label, { exact: true }).selectOption(value), cards = () => page.getByRole('group', { name: '보기 방식' }).getByRole('button', { name: '카드' }).click();
/** Opens a line and remembers how the list stood then; `back` must bring all of it again, with that line in sight and chosen. */
async function open1(id, there) { await line(id).scrollIntoViewIfNeeded(); await page.waitForTimeout(350); const before = await seen(); await line(id).click(); await page.waitForURL(there); await page.locator('h1').first().waitFor(); return before; }
async function same(before, id, what) { await page.waitForURL((url) => url.pathname === '/studio/catalog'); await page.waitForFunction((want) => document.activeElement?.dataset.catalogRow === want, id, { timeout: 10_000 }); await page.waitForTimeout(500); const now = await seen(); assert.equal(now.inView, true, `${what}: the line is in sight`); assert.ok(Math.abs(now.top - before.top) <= 2, `${what}: ${now.top} instead of ${before.top}`); assert.deepEqual({ ...now, top: 0, on: '', inView: 0 }, { ...before, top: 0, on: '', inView: 0 }, what); }
const blank = { address: '/studio/catalog', q: '', type: '', state: '', sale: '', lang: '', sort: 'updated', view: '목록' };
const fresh = async (what) => { await page.waitForFunction(() => location.pathname + location.search === '/studio/catalog' && document.querySelector('[data-catalog] input[type=search]')?.value === '' && scrollY === 0); await page.waitForTimeout(500); const { lines, top, on, inView, ...now } = await seen(); assert.deepEqual(now, blank, what); assert.equal(top, 0, what); assert.equal(on, '', what); assert.ok(lines <= 60, what); };
const menu = () => page.getByRole('navigation', { name: '운영 메뉴' }).getByRole('link', { name: '전체 상품' }).click();

test('REG-S-16 a workbook of the code: search, kind, language and cards are there again after the back button, forward and back, and the link of Studio', async () => {
  await page.setViewportSize({ width: 1280, height: 800 }); await page.goto('/studio'); await menu(); await page.locator('[data-catalog]').waitFor(); await page.waitForTimeout(500);
  await choose('종류', 'book'); await choose('PDF 언어', 'ja'); await page.getByLabel('찾기', { exact: true }).pressSequentially('korean-handwriting-ja-12', { delay: 15 }); await cards(); const id = 'book/korean-handwriting-ja-12', there = '**/studio/texts/product/korean-handwriting-ja-12';
  const before = await open1(id, there); assert.deepEqual([before.q, before.type, before.lang, before.view, before.lines], ['korean-handwriting-ja-12', 'book', 'ja', '카드', 1]);
  await page.goBack(); await same(before, id, 'back'); await page.goForward(); await page.waitForURL(there); await page.goBack(); await same(before, id, 'back a second time');
  await line(id).click(); await page.waitForURL(there); await page.getByRole('link', { name: '전체 상품 목록으로' }).click(); await same(before, id, 'the link'); await page.reload(); await page.locator('[data-catalog]').waitFor(); const again = await seen(); assert.deepEqual([again.q, again.view, again.lines], [before.q, '카드', 1], 'reload');
  await page.goto('/studio/texts/product/korean-handwriting-ja-12'); await page.locator('[data-content-editor]').waitFor(); await page.waitForTimeout(300); assert.equal(await page.getByRole('link', { name: '전체 상품 목록으로' }).count(), 0, 'not opened from the list');
});

test('REG-S-17 a product of the earlier kind, far down a long list: the lines loaded, the place and the line come back; closing its window leads to the same list, also after a save', async () => {
  await rows(`insert into public.products (slug, title, price_krw, description, category_id, status, duration_months, dated, year_from, month_from, year_to, month_to, colour, series) select 'diary-' || lpad((900000 + n)::text, 6, '0'), '아쿠아 시험 다이어리 ' || lpad(n::text, 3, '0'), 1000, 'TEST ONLY', c.id, 'draft', 12, true, 2027, 1, 2027, 12, 'aqua_2027', 'test-' || n from generate_series(1, 130) n cross join (select id from public.product_categories where kind = 'diary' limit 1) c`);
  await page.goto('/studio/catalog'); await page.waitForTimeout(500); await choose('종류', 'diary'); await page.getByLabel('찾기', { exact: true }).fill('아쿠아'); await choose('정렬', 'name'); await cards(); assert.equal((await seen()).lines, 60); await page.getByRole('button', { name: '60개 더 보기' }).click(); assert.equal((await seen()).lines, 120);
  const id = 'product/diary-900085', there = '**/studio/products/diary-900085', drawer = page.locator('dialog[open]');
  const before = await open1(id, there); assert.ok(before.top > 1000); await drawer.waitFor(); await page.goBack(); await same(before, id, 'back');
  await line(id).click(); await page.waitForURL(there); await drawer.getByRole('button', { name: '닫기', exact: true }).first().click(); await same(before, id, 'closed');
  await line(id).click(); await page.waitForURL(there); await drawer.locator('textarea').first().fill('TEST ONLY changed'); await drawer.getByRole('button', { name: /저장/ }).first().click(); await page.waitForURL(/saved=/); await drawer.getByRole('button', { name: '닫기', exact: true }).first().click(); await same(before, id, 'closed after a save');
  // Opened from its own list, it still closes to that one.
  await page.goto('/studio/products?category=diary'); await page.goto('/studio/products/diary-900085'); await drawer.waitFor(); await drawer.getByRole('button', { name: '닫기', exact: true }).first().click(); await page.waitForURL((url) => url.pathname === '/studio/products');
});

test('REG-S-18 a product registered here: every filter comes back after a change was saved; the menu opens the list anew, and the search of Studio leaves it alone', async () => {
  await page.goto('/studio/catalog'); await page.waitForTimeout(500); await choose('종류', 'book'); await choose('공개 상태', 'live'); await choose('판매', 'on_sale'); await choose('PDF 언어', 'en'); await choose('정렬', 'state'); await cards(); await page.getByLabel('찾기', { exact: true }).fill('test book');
  const id = 'goods/sample-one--en', there = '**/studio/register?edit=sample-one--en', before = await open1(id, there); assert.deepEqual([before.type, before.state, before.sale, before.lang, before.sort, before.view, before.lines], ['book', 'live', 'on_sale', 'en', 'state', '카드', 1]);
  await page.locator('[data-register]').waitFor(); await page.goBack(); await same(before, id, 'back');
  await line(id).click(); await page.waitForURL(there); await page.locator('[data-register]').waitFor(); await mode('단계별'); await step(4); await input('pdf.booth_price').fill('61236'); await save(); await state('모두 저장됨'); await step(0); await page.getByRole('link', { name: '상품 목록' }).click(); await same(before, id, 'the link after a save');
  // The search of Studio asks the server; the list behind it stays as it is.
  await page.keyboard.press('ControlOrMeta+k'); const find = page.getByRole('dialog', { name: '메뉴와 상품 검색' }); await find.getByLabel('찾을 말').fill('sample'); await find.getByRole('button', { name: /시험 교재/ }).first().waitFor(); await find.getByRole('button', { name: '닫기' }).click(); assert.equal((await seen()).address, before.address);
  // The menu: from the filtered list itself, and from an editor that was opened from it.
  await menu(); await fresh('the menu on the list'); await page.goBack(); await page.waitForFunction((address) => location.pathname + location.search === address && document.querySelector('[data-catalog] input[type=search]')?.value === 'test book', before.address);
  await line(id).click(); await page.waitForURL(there); await page.locator('[data-register]').waitFor(); await menu(); await fresh('the menu in the editor');
  await page.getByRole('button', { name: /개 더 보기/ }).click(); await page.evaluate(() => scrollTo(0, 2500)); await page.waitForTimeout(400); await page.getByRole('navigation', { name: '운영 메뉴' }).getByRole('link', { name: '미디어' }).click(); await page.waitForURL('**/studio/media'); await menu(); await fresh('the menu after scrolling'); await page.goBack(); await page.waitForURL('**/studio/media'); await page.goBack(); await page.waitForFunction(() => location.pathname === '/studio/catalog' && Math.abs(scrollY - 2500) <= 2 && document.querySelectorAll('[data-catalog-row]').length > 60);
});

test('REG-S-19 a product registered here is one line of the sales links, with its own link, and way there and back; the numbers are those of the list of all products', async () => {
  await page.goto('/studio/catalog'); await page.waitForTimeout(400);
  await page.goto('/studio/links'); await page.locator('[data-links]').waitFor(); await page.waitForTimeout(400); assert.equal(await page.locator('[data-links] [role=alert]').count(), 0, 'everything could be read');
  const products = Number(await page.locator('[data-total=products]').innerText()), shown = Number(await page.locator('[data-links-count]').innerText()); assert.equal(products, shown); assert.ok(products > 24);
  await page.getByLabel('찾기', { exact: true }).fill('sample-one'); const row = page.locator('[data-links-row="goods/sample-one"]'); await row.waitFor(); assert.equal(await page.locator('[data-links-row]').count(), 1, 'one product, whatever the number of its editions');
  await row.click(); const link = page.locator('[data-link="goods/sample-one--en"]'); await link.waitFor(); assert.match(await link.innerText(), /개별 설정/); assert.equal(await link.getAttribute('data-link-sale'), 'on_sale');
  await link.getByRole('link', { name: '편집' }).click(); await page.waitForURL('**/studio/register?edit=sample-one--en'); await page.locator('[data-register]').waitFor(); await page.goBack(); await row.waitFor(); await page.waitForTimeout(500);
  assert.deepEqual([await page.getByLabel('찾기', { exact: true }).inputValue(), await row.getAttribute('aria-expanded')], ['sample-one', 'true']);
});
