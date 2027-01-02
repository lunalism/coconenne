// A book registered with as little typing as possible (BOOK-S), with real Auth, PostgREST and PostgreSQL 17: what its name, its cover, its pages
// and a product.json say fills the draft; pictures that fail are never called ready; nothing is sold or public by itself. Invented books only.
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bookPdf, testPdf } from '../support/pdf.mjs';
import { openDesk } from './goods-desk.mjs';

let desk, stack, page, rows;
const pdf = (name, options) => ({ name, mimeType: 'application/pdf', buffer: bookPdf(options) });
const input = (id) => page.locator(`input[data-field="${id}"], textarea[data-field="${id}"], select[data-field="${id}"]`).first(), value = (id) => input(id).inputValue(), pages = () => page.locator('[data-page-row]').evaluateAll((all) => all.map((one) => `${one.dataset.pageRow}${one.querySelector('img') ? '' : '-'}`));
const mode = (name) => page.getByRole('group', { name: '편집 방식' }).getByRole('button', { name }).click(), tongue = (name) => page.getByRole('group', { name: '쓰는 언어' }).first().getByRole('button', { name }).click(), save = () => page.getByRole('button', { name: /^초안( \d+개)? 저장$/ }).click(), header = (text) => page.locator('[data-register-state]').filter({ hasText: text }).waitFor({ timeout: 60_000 });
const start = async () => { await page.goto('/studio/register'); await page.locator('[data-register="start"]').waitFor(); const old = page.getByRole('button', { name: '이 기록 지우기' }); if (await old.isVisible().catch(() => false)) await old.click(); };
const put = (files) => page.locator('[data-drop] input').first().setInputFiles(files), note = (state) => page.locator(`[data-row-state="${state}"]`), table = (state, n) => page.waitForFunction(([s, count]) => document.querySelectorAll(`[data-register-row][data-state="${s}"]`).length === count, [state, n], { timeout: 60_000 });
/** The screen opens in the way of editing that was used last. */
const sheet = async () => { await page.locator('[data-register]:not([data-register="start"])').waitFor(); await mode('표 형식'); };
const count = async (sql) => (await rows(sql))[0].n, media = () => count('select count(*)::int as n from private.media_files'), stored = async (kind, key) => (await rows(`select content from private.content_versions where kind = $1 and key = $2 order by updated_at desc limit 1`, [kind, key]))[0]?.content, open = () => count(`select count(*)::int as n from private.content_versions where state = 'published' and kind in ('item', 'pdf', 'collection')`);
const fail = (how) => page.evaluate((to) => { window.failPictures = to; }, how);

before(async () => {
  desk = await openDesk(); ({ stack, page, rows } = desk); page.on('pageerror', (error) => console.log('pageerror', error.message));
  // A browser that cannot make a picture: of a page by its place in the row, or none at all.
  await page.addInitScript(() => { const real = HTMLCanvasElement.prototype.toBlob; window.failPictures = sessionStorage.getItem('fail-pictures'); let n = 0; HTMLCanvasElement.prototype.toBlob = function (done, ...rest) { n += 1; if (window.failPictures === 'all' || (window.failPictures && window.failPictures.split(',').includes(String(n)))) return done(null); return real.call(this, done, ...rest); }; });
}, { timeout: 120_000 });
after(() => desk?.close());
afterEach(async (context) => { await page?.unrouteAll({ behavior: 'ignoreErrors' }); await page?.evaluate(() => { sessionStorage.removeItem('fail-pictures'); window.failPictures = null; }).catch(() => {}); if (context.passed === false) await page?.screenshot({ path: join(stack.work, `${context.name.slice(0, 9)}.png`), fullPage: true }).catch(() => {}); });

test('BOOK-S-01 a PDF alone: name, number, languages, address and the pages worth showing are there; the sale, the price and the checks are not', async () => {
  await start(); await put([pdf('COCONENNE_Kitchen_Korean_EN_Vol03_Final.pdf', { volume: 3 })]); await page.locator('[data-register="steps"]').waitFor(); await page.locator('[data-register-state]').filter({ hasText: '저장 안 됨' }).waitFor(); await mode('전체 편집'); await page.locator('[data-page-row="7"] img').waitFor();
  assert.deepEqual(await pages(), ['4', '5', '7'], 'expressions, dialogue and handwriting, not the instructions and the contents'); assert.match(await page.locator('[data-register-pages]').innerText(), /추천: 핵심 표현[\s\S]*추천: 실전 회화[\s\S]*추천: 필기 연습/);
  assert.deepEqual([await value('row.key'), await value('row.language'), await value('item.learning'), await value('item.explanation'), await value('item.volume'), await value('pdf.pages'), await value('pdf.paper')], ['kitchen-korean-en-03', 'en', 'ko', 'en', '3', '10', 'A4']);
  await tongue(/영어/); assert.equal(await value('item.title'), 'Kitchen Korean Workbook Vol. 03: Ordering and Serving'); assert.match(await value('item.summary'), /^Ordering and Serving: a Korean workbook explained in English/); await tongue(/일본어/); assert.equal(await value('item.title'), '', 'no Japanese name is made up');
  assert.deepEqual([await page.locator('[data-ask]').count(), await page.getByText('정답 쪽으로').count()], [0, 0]); assert.match(await page.locator('[data-register]').innerText(), /파일 이름에서 자동으로 넣었습니다/);
  assert.deepEqual([await value('pdf.sale_state'), await value('pdf.price_minor'), await value('pdf.sale_url')], ['preparing', '', '']); for (const name of ['original_ok', 'licence_ok', 'sale_ok']) assert.equal(await page.locator(`input[data-field="pdf.${name}"]`).isChecked(), false);
  // Every way of editing shows the same, and what the operator writes stays when the same file is given again.
  for (const way of ['표 형식', '단계별', '전체 편집']) await mode(way); await tongue(/영어/); await input('item.title').fill('My own name'); await page.locator('[data-register-pages] [data-drop] input').setInputFiles([pdf('COCONENNE_Kitchen_Korean_EN_Vol03_Final.pdf', { volume: 3 })]); await note('ready').filter({ hasText: '같은 파일' }).waitFor(); assert.equal(await value('item.title'), 'My own name');
  const before = await open(); await save(); await header('모두 저장됨'); const item = await stored('item', 'kitchen-korean-en-03'), file = await stored('pdf', 'kitchen-korean-en-03--en'); assert.equal(item.en.title, 'My own name'); assert.deepEqual(file.shared.page_numbers, ['4', '5', '7']); assert.ok(!file.shared.price_minor && !file.shared.original_ok && !file.shared.sale_url); assert.equal(await open(), before, 'nothing went public');
});

test('BOOK-S-02 no picture can be made: never ready, the words stay, only what is missing is made again, and nothing is stored twice', async () => {
  await start(); await page.evaluate(() => sessionStorage.setItem('fail-pictures', 'all')); await start(); await put([pdf('Market_Korean_EN_Vol01.pdf', { series: 'Market Korean Workbook', volume: 1 })]);
  await note('short').filter({ hasText: '한 장도 만들지 못했습니다' }).waitFor(); assert.doesNotMatch(await note('short').innerText(), /인터넷/); await mode('전체 편집'); assert.deepEqual(await pages(), ['4-', '5-', '7-']); await tongue(/영어/); assert.match(await value('item.title'), /^Market Korean Workbook/); await input('item.summary').fill('Words of my own.');
  // The words can be stored although no picture could be: that is what it says, and it is not called saved.
  const before = await media(); await save(); await note('short').filter({ hasText: '초안은 저장했지만' }).waitFor(); assert.equal(await media(), before); await header('저장 안 됨'); let item = await stored('item', 'market-korean-en-01'); assert.ok(!item.shared.cover_media); assert.equal(item.en.summary, 'Words of my own.'); assert.equal(await page.getByRole('button', { name: '이 상품 공개 확인하기' }).isDisabled(), true);
  const versions = () => count(`select count(*)::int as n from private.content_versions where key like 'market-korean-en-01%'`), made = await versions(); await save(); await note('failed').filter({ hasText: '그림을 아직 만들지 못했습니다' }).waitFor(); assert.equal(await versions(), made, 'pressing again stores nothing anew');
  await fail(null); await page.locator('[data-redraw]').first().click(); await page.locator('[data-page-row="7"] img').waitFor(); await page.waitForFunction(() => !document.querySelector('[data-redraw]')); assert.deepEqual(await pages(), ['4', '5', '7']); assert.equal(await value('item.summary'), 'Words of my own.');
  await save(); await header('모두 저장됨'); assert.equal(await media(), before + 4, 'a cover and three pages, once each'); item = await stored('item', 'market-korean-en-01'); assert.ok(item.shared.cover_media); assert.equal((await stored('pdf', 'market-korean-en-01--en')).shared.page_media.length, 3);
});

test('BOOK-S-03 one of the pictures fails: the others stand and are not made again; an upload that fails is told apart', async () => {
  await start(); await page.evaluate(() => sessionStorage.setItem('fail-pictures', '3')); await start(); await put([pdf('Station_Korean_EN_Vol02.pdf', { series: 'Station Korean Workbook', volume: 2 })]); await note('short').filter({ hasText: '그림을 만들지 못한 쪽: 5쪽' }).waitFor(); await mode('전체 편집'); assert.deepEqual(await pages(), ['4', '5-', '7']);
  const first = await page.locator('[data-page-row="4"] img').getAttribute('src'); await fail(null); await page.locator('[data-redraw]').first().click(); await note('short').waitFor({ state: 'detached' }); await page.locator('[data-page-row="5"] img').waitFor(); assert.equal(await page.locator('[data-page-row="4"] img').getAttribute('src'), first);
  // Another page in the place of one that cannot be made ends the warning too. Then the connection fails while a picture is on its way.
  const before = await media(); await page.route('**/storage/v1/object/upload/**', (route) => route.abort()); await save(); await note('failed').filter({ hasText: '인터넷 연결이 끊겼습니다' }).waitFor(); assert.doesNotMatch(await note('failed').innerText(), /그림을 만들지 못/); assert.equal(await stored('item', 'station-korean-en-02'), undefined);
  await page.unrouteAll({ behavior: 'ignoreErrors' }); await save(); await header('모두 저장됨'); assert.equal(await media(), before + 4);
  // Another file takes the place of the first: no picture of the old one is left in the row.
  await page.locator('[data-register-pages] [data-drop] input').setInputFiles([pdf('Station_Korean_EN_Vol02_Revised.pdf', { series: 'Station Korean Workbook', volume: 2, mark: 'revised' })]); await page.locator('[data-row-state]').filter({ hasText: '다른 파일입니다' }).waitFor(); assert.ok(!(await page.locator('[data-page-row] img').evaluateAll((all) => all.map((one) => one.src))).includes(first)); assert.equal(await value('row.key'), 'station-korean-en-02');
});

test('BOOK-S-04 a folder of books: each takes its own information, in order; a broken product.json keeps its PDF, differences are asked, a price in a file is not taken', async () => {
  const folder = join(await mkdtemp(join(tmpdir(), 'cn-books-')), 'Garden'), vol = (n) => join(folder, `Vol${String(n).padStart(2, '0')}`), series = 'Garden Korean Workbook', file = (n) => `Garden_Korean_EN_Vol${String(n).padStart(2, '0')}_Final.pdf`;
  for (const n of [1, 2, 3, 10]) { await mkdir(vol(n), { recursive: true }); await writeFile(join(vol(n), file(n)), bookPdf({ series, volume: n, under: `Theme ${n}` })); }
  const info = (n, more = {}) => JSON.stringify({ schemaVersion: 1, file: file(n), productType: 'workbook', series: 'garden-korean-en', volume: n, category: 'conversation', learningLanguage: 'ko', explanationLanguage: 'en', titles: { en: `Garden Korean ${n}` }, previewPages: [5, 6], pageNotes: { 5: { en: 'Dialogue|At the counter' } }, ...more });
  await Promise.all([writeFile(join(vol(1), 'product.json'), info(1, { price: 9.99, saleUrl: 'https://example-shop.gumroad.com/l/x', published: true })), writeFile(join(vol(1), 'Description_EN.txt'), 'TEST ONLY first volume.'), writeFile(join(vol(2), 'product.json'), '{ broken'), writeFile(join(vol(3), 'product.json'), info(3, { explanationLanguage: 'ja' })), writeFile(join(vol(10), 'product.json'), info(10, { pageCount: 99 })), writeFile(join(folder, 'Registration_Report.html'), '<p>report</p>'), mkdir(join(folder, 'QA')).then(() => writeFile(join(folder, 'QA', 'Check.pdf'), testPdf('Check', 3)))]);
  const before = await open(); await start(); await page.locator('[data-folder] input').setInputFiles(folder); await sheet(); await table('ready', 4);
  assert.deepEqual(await page.locator('[data-register-row]').evaluateAll((all) => all.map((one) => one.dataset.registerRow)), ['garden-korean-en-01', 'garden-korean-en-02', 'garden-korean-en-03', 'garden-korean-en-10']);
  const text = await page.locator('[data-register]').innerText(); for (const line of [/price, saleUrl, published은\(는\) 파일에서 가져오지 않습니다/, /JSON 형식이 아니어서/, /99쪽인데 파일은 10쪽/, /등록에 쓰지 않은 파일 2개/]) assert.match(text, line);
  const row = (key) => page.locator(`[data-register-row="garden-korean-en-${key}"]`); assert.match(await row('02').locator('[data-field="item.title"]').inputValue(), /^Garden Korean Workbook Vol\. 02: Theme 2$/); assert.equal(await row('01').locator('[data-field="pdf.price_minor"]').inputValue(), '');
  assert.match(await row('03').locator('[data-ask="language"]').innerText(), /등록 정보: 일본어, 파일 이름: 영어/); await row('03').locator('[data-ask="language"]').getByRole('button', { name: '영어' }).click(); assert.equal(await row('03').locator('[data-field="row.language"]').inputValue(), 'en'); assert.equal(await page.locator('[data-ask]').count(), 0);
  await save(); await table('saved', 4); const item = await stored('item', 'garden-korean-en-01'), one = await stored('pdf', 'garden-korean-en-01--en'); assert.deepEqual([item.en.title, item.en.summary, item.shared.category, one.shared.page_numbers, one.en.page_text[0]], ['Garden Korean 1', 'TEST ONLY first volume.', 'conversation', ['5', '6'], 'Dialogue|At the counter']); assert.ok(!one.shared.price_minor && !one.shared.sale_url && !one.shared.original_ok); assert.equal(one.shared.sale_state, 'preparing'); assert.equal(await open(), before, 'nothing went public');
  // The same folder again: every file is known. A revised file of a volume is not written over it.
  await start(); await page.locator('[data-folder] input').setInputFiles(folder); await sheet(); await table('known', 4); await start(); await put([pdf('Garden_Korean_EN_Vol01_Revised.pdf', { series, volume: 1, mark: 'second' })]); await page.locator('[data-ask="key"]').filter({ hasText: '개정판이면 교체' }).waitFor(); await page.getByRole('button', { name: '등록된 상품에서 교체' }).first().waitFor();
  await page.locator('[data-ask="key"]').getByRole('button', { name: /garden-korean-en-01-2/ }).click(); await mode('전체 편집'); assert.equal(await value('row.key'), 'garden-korean-en-01-2');
});

test('BOOK-S-05 leaving, taking out of the list and closing the window: nothing goes on behind, and the work is offered again', async () => {
  await start(); await put([pdf('Harbour_Korean_EN_Vol01.pdf', { series: 'Harbour Korean Workbook' }), pdf('Harbour_Korean_EN_Vol02.pdf', { series: 'Harbour Korean Workbook', volume: 2 })]); await sheet(); await page.locator('[data-register-row="harbour-korean-en-02"]').getByRole('button', { name: /빼기/ }).click(); await table('ready', 1); await page.waitForTimeout(600); assert.equal(await page.locator('[data-register-row]').count(), 1);
  await page.waitForFunction(() => (localStorage.getItem('cn-register') ?? '').includes('Harbour Korean Workbook')); page.once('dialog', (dialog) => dialog.accept()); await page.goto('/studio/register'); await page.locator('[data-register-left]').getByRole('button', { name: '이어 쓰기' }).click(); await mode('전체 편집'); await tongue(/영어/); assert.match(await value('item.title'), /^Harbour Korean Workbook Vol\. 01/); assert.deepEqual(await pages(), ['4-', '5-', '7-']);
  await page.locator('[data-register-pages] [data-drop] input').setInputFiles([pdf('Harbour_Korean_EN_Vol01.pdf', { series: 'Harbour Korean Workbook' })]); await page.locator('[data-page-row="7"] img').waitFor(); assert.match(await value('item.title'), /^Harbour Korean Workbook Vol\. 01/); await save(); await header('모두 저장됨');
  // A PDF without any letters, and one that is no PDF.
  await start(); await put([{ name: 'Brush_KO_Vol01.pdf', mimeType: 'application/pdf', buffer: blank(6) }, { name: 'Torn.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 torn') }]); await sheet(); await table('ready', 1); await table('broken', 1); assert.match(await page.locator('[data-register-row][data-state="ready"]').innerText(), /2, 3, 4쪽은 글자를 읽을 수 없어 정답 쪽인지 알 수 없습니다/);
});
test('BOOK-S-06 the questions, the reasons and “make the pictures again” fit on a desk and on a phone, in every way of editing', async () => {
  await start(); await page.evaluate(() => sessionStorage.setItem('fail-pictures', '2')); await start(); await put([pdf('A_Rather_Long_Name_For_A_Book_Of_Kitchen_Words_Vol04_Final.pdf', { series: 'Kitchen Words', volume: 3 })]); await sheet(); await mode('전체 편집'); await note('short').waitFor(); await page.locator('[data-ask]').first().waitFor();
  for (const [width, height] of [[1280, 800], [390, 844]]) for (const way of ['전체 편집', '단계별', '표 형식']) {
    await page.setViewportSize({ width, height }); await mode(way); await page.locator('[data-redraw]').first().waitFor();
    const found = await page.evaluate((phone) => { const out = []; if (document.documentElement.scrollWidth > innerWidth) out.push('sideways'); for (const one of document.querySelectorAll('[data-ask] button, [data-redraw], [data-ask], [data-register-pages] li')) { const box = one.getBoundingClientRect(); if (!box.width) continue; if (one.tagName === 'BUTTON' && phone && box.height < 44) out.push(`low ${one.textContent} ${box.height}`); if (parseFloat(getComputedStyle(one).fontSize) < 12) out.push(`small ${one.textContent}`); if (!one.closest('table') && box.right > innerWidth + 1) out.push(`wide ${one.textContent}`); } return out; }, width < 600);
    assert.deepEqual(found, [], `${way} ${width}`); if (process.env.BOOK_SHOTS) await page.screenshot({ path: join(process.env.BOOK_SHOTS, `${width}-${way}.png`), fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
});
/** Pages without a letter, as a book of drawings has. */
function blank(pages) { return Buffer.from(testPdf('x', pages).toString('latin1').replace(/BT [^\n]*? ET/g, (text) => `0 0 m 9 9 l S${' '.repeat(text.length - 13)}`), 'latin1'); }
