// The owner's own unpublished PDFs, registered through Studio in the isolated stack: real page counts, covers and inside pages of the new
// series, before they are on sale anywhere. Reads the PDFs and never writes beside them. Prices and sales addresses here are invented.
//   COCONENNE_ORIGINALS (folder of the PDFs), COCONENNE_ORIGINALS_LIST (words and pages, JSON), COCONENNE_SHOTS (optional: folder for screens)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { join } from 'node:path';
import { openDesk } from './goods-desk.mjs';

const { COCONENNE_ORIGINALS: folder, COCONENNE_ORIGINALS_LIST: listFile, COCONENNE_SHOTS: shots } = process.env, off = !folder || !listFile;
const list = off ? {} : JSON.parse(readFileSync(listFile, 'utf8')), prices = off ? {} : JSON.parse(readFileSync(process.env.COCONENNE_ORIGINALS_PRICES, 'utf8')), testPrice = prices.book, sets = prices.sets ?? [] /* review prices and what the page must say about them; not in the repository */, sale = (key, n) => `https://example-shop.gumroad.com/l/${key}-${n}`;
let desk;
const shot = async (page, name, options = {}) => {
  if (!shots) return;
  // Pictures further down load when they come near: the whole page is passed through once.
  if (options.fullPage) await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((done) => setTimeout(done, 60)); } await Promise.all([...document.images].filter((one) => !one.complete).map((one) => new Promise((done) => { one.onload = one.onerror = done; setTimeout(done, 4000); }))); scrollTo({ top: 0, behavior: 'instant' }); });
  await page.screenshot({ path: join(shots, `${name}.jpg`), type: 'jpeg', quality: 82, ...options });
};
const pathOf = (series, book) => join(folder, series.folder, series.sub ?? 'final', book.file);
before(async () => { if (!off) desk = await openDesk(); }, { timeout: 120_000 });
after(() => desk?.close());

for (const [code, series] of Object.entries(list).filter(([one]) => !process.env.COCONENNE_ORIGINALS_ONLY || process.env.COCONENNE_ORIGINALS_ONLY === one)) test(`ORIGINALS ${code}: ${series.books.length} real PDFs become a series of its own language`, { timeout: 170_000 }, async () => {
  const { page, visitor, rows } = desk, prefix = code === 'ko' ? '' : `/${code}`, files = series.books.map((book) => pathOf(series, book)), before = files.map((file) => statSync(file).mtimeMs);
  await page.goto('/studio/goods'); await shot(page, `studio-new-${code}`, { fullPage: true });
  await desk.newSeries({ key: series.key, name: series.studio, learning: series.learning, explanation: series.explanation, own: series.own });
  for (const [n, [from, count, price]] of sets.entries()) {
    await page.getByLabel('Gumroad 주소').nth(n).fill(sale(series.key, `set${n + 1}`)); await page.getByLabel('권수', { exact: true }).nth(n).fill(String(count));
    await page.getByLabel(/^시작 권 번호/).nth(n).fill(String(from)); await page.getByLabel('가격 (달러)').nth(n).fill(price);
  }
  await page.locator('[data-save-state="saved"]').waitFor();
  await shot(page, `studio-series-${code}`, { fullPage: true });
  await desk.openImport({ series: series.key, price: testPrice });
  await desk.put([...files, ]); await desk.states('ready', files.length);
  await desk.put([desk.csvOf(series.books.map((book) => [book.file, book.volume, `${book.title} — ${book.subtitle}`, book.summary, '', sale(series.key, book.volume), book.preview.join(' ')]))]);
  const first = page.locator(`[data-import-row="${series.books[0].file}"]`);
  await page.waitForFunction(([name, url]) => [...document.querySelectorAll(`[data-import-row="${name}"] input`)].some((input) => input.value === url), [series.books[0].file, sale(series.key, series.books[0].volume)]);
  await shot(page, `studio-import-ready-${code}`);
  await first.getByRole('button', { name: /공개할 쪽 고르기/ }).click(); await first.locator('button[data-page="12"] img').waitFor(); await first.scrollIntoViewIfNeeded(); await shot(page, `studio-import-pages-${code}`);
  await first.getByRole('button', { name: '쪽 고르기 닫기' }).click();
  const started = Date.now();
  await page.getByRole('button', { name: `${files.length}개를 초안으로 저장` }).click();
  await desk.states('done', files.length);
  console.log(`${code}: ${files.length} files, pictures made and stored in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  console.log(`${code}: ${desk.stack.gateway.files.size} pictures, ${([...desk.stack.gateway.files.values()].reduce((sum, { body }) => sum + body.length, 0) / 1e6).toFixed(2)} MB stored`);
  await page.evaluate(() => scrollTo(0, 0)); await shot(page, `studio-import-done-${code}`);
  // The page count and fingerprint the browser found are those of the files; the pages are the listed ones.
  for (const [at, book] of series.books.entries()) {
    const [{ content }] = await rows(`select content from private.content_versions where kind = 'pdf' and content #>> '{shared,source_name}' = $1`, [book.file]);
    assert.equal(Number(content.shared.pages), book.pages, book.file); assert.equal(content.shared.source_sha256, createHash('sha256').update(readFileSync(files[at])).digest('hex'), book.file);
    assert.deepEqual(content.shared.page_numbers.map(Number), book.preview, book.file);
  }
  // The longer words are typed on each product's page in real use; here they are put into the drafts together.
  await rows(`update private.content_versions set content = jsonb_set(jsonb_set(content, '{shared,cover_title}', to_jsonb($2::text)), array[$3], coalesce(content -> $3, '{}') || $4::jsonb) where kind = 'collection' and key = $1`, [series.key, series.cover, code, JSON.stringify({ learners: series.learners, goal: series.goal, note: series.note })]);
  for (const book of series.books) {
    await rows(`update private.content_versions set content = jsonb_set(content, array[$2, 'page_text'], $3::jsonb) where kind = 'pdf' and content #>> '{shared,source_name}' = $1`, [book.file, code, JSON.stringify(book.captions)]);
  }
  await page.goto('/studio/goods'); await shot(page, `studio-drafts-${code}`);
  await desk.publishAll(1 + 2 * files.length); await shot(page, `studio-published-${code}`);
  for (const [size, width] of [['pc', 1440], ['phone', 390]]) {
    await visitor.setViewportSize({ width, height: 900 });
    await visitor.goto(`${prefix}/books`);
    const offered = await visitor.locator(`[data-series="${series.key}"] [data-offer-sets]`).innerText(), money = [...offered.matchAll(/\$(\d+\.\d\d)/g)].map((one) => one[1]), percent = [...offered.matchAll(/\((\d+)%\)/g)].map((one) => one[1]);
    // The page rounds a discount down, so it is never overstated.
    assert.deepEqual(percent, prices.percent, offered); for (const [amount, times] of prices.money) assert.equal(money.filter((one) => one === amount).length, times, `${amount}: ${offered}`);
    await shot(visitor, `books-${code}-${size}`, { fullPage: true });
    for (const n of [1, 5, 10]) {
      const answer = await visitor.goto(`${prefix}/products/${series.key}-${String(n).padStart(2, '0')}`);
      assert.equal(answer.status(), 200);
      await visitor.waitForLoadState('load');
      assert.equal(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nothing wider than the screen');
      if (n !== 10) await shot(visitor, `${code}-vol${n}-${size}`, { fullPage: true });
    }
  }
  const words = await visitor.locator('main').innerText(); assert.ok(words.includes(series.books.at(-1).subtitle) && words.includes(String(series.books.at(-1).pages)));
  for (const other of ['', '/en', '/ja'].filter((one) => one !== prefix)) { await visitor.goto(`${other}/books`); assert.equal(await visitor.locator(`a[href*="${series.key}"]`).count(), 0, other); }
  assert.deepEqual(files.map((file) => statSync(file).mtimeMs), before, 'the owner’s files are as they were');
});
