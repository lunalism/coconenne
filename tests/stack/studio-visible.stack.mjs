// What visitors can know of a product, and what Studio says about it (VIS-01 to 08), with real Auth, PostgREST and PostgreSQL 17:
// a hidden product with a public edition, both hidden in one step, a product without an edition, and the button of one on sale.
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { testPdf } from '../support/pdf.mjs';
import { openDesk } from './goods-desk.mjs';
import { appUrl, gatewayUrl } from './stack.mjs';

/** Visits are counted by a collector that is not there: VIS-08 answers in its place, and everywhere else the site goes on without it. */
const collector = 'http://127.0.0.1:45999/umami', counted = { COCONENNE_ANALYTICS_TRACKING: '1', UMAMI_SCRIPT_URL: `${collector}/script.js`, UMAMI_HOST_URL: collector, UMAMI_WEBSITE_ID: '4b7d2f1e-1c2b-4a5d-9e8f-0a1b2c3d4e5f' };
let desk, stack, page, rows, hooks;
const shopUrl = (name) => `https://example-shop.gumroad.com/l/${name}`, shot = async (name) => { if (process.env.COCONENNE_SHOTS) await page.screenshot({ path: join(process.env.COCONENNE_SHOTS, `${name}.jpg`), type: 'jpeg', quality: 84, fullPage: true }); };
const ask = (name, args) => fetch(`${gatewayUrl}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: stack.keys.anon, 'content-type': 'application/json' }, body: JSON.stringify(args) });
const status = async (path) => (await fetch(appUrl + path, { redirect: 'manual' })).status, shownOf = async (key) => Object.fromEntries((await rows(`select kind, shown from private.content_items where key like $1`, [`${key}%`])).map((one) => [one.kind, one.shown]));
const live = async (kind, key) => (await rows(`select content from private.content_versions where kind = $1 and key = $2 and state = 'published'`, [kind, key]))[0].content.shared;
const address = (id) => `${gatewayUrl}/storage/v1/object/public/shop-pictures/media/${id}/${[...stack.gateway.files.keys()].find((name) => name.includes(`${id}/original.`)).split('/').at(-1)}`;
const places = ['/en/books', '/en', '/books', '/ja/books', '/en/search?q=Visible', '/sitemap.xml', '/llms.txt'];
/** Pages as HTML and as the data of a navigation, and the public function for every kind, in one text. Pages are made anew at a visit after a change, so they are asked twice. */
async function visible() { let text = ''; for (let turn = 0; turn < 2; turn += 1) text = (await Promise.all([...places.flatMap((path) => [fetch(appUrl + path), fetch(appUrl + path, { headers: { RSC: '1' } })]), ...['category', 'collection', 'item', 'pdf'].map((kind) => ask('content_public', { p_kind: kind }))].map(async (one) => (await one).text()))).join('\n'); return text; }
/** Nothing that only this volume has: its key, its address to buy at, its words and its pictures. */
async function gone(n, pictures) {
  const text = await visible(), key = `vis-en-0${n}`; for (const word of [key, `l/vis-${n}"`, `Visible volume ${n}`, ...pictures]) assert.ok(!text.includes(word), `a visitor gets “${word}”`);
  for (const path of [`/en/products/${key}`, `/products/${key}`, `/ja/products/${key}`, ...pictures.map((id) => `/api/media/${id}/320`)]) assert.equal(await status(path), 404, path);
  assert.deepEqual(await (await ask('media_public', { p_ids: pictures.join(',') })).json(), []); for (const id of pictures) assert.notEqual((await fetch(address(id))).status, 200, 'the public copy of a picture');
}
const openItem = async (n) => { await page.goto(`/studio/goods/item/vis-en-0${n}`); await page.locator('[data-content-editor] fieldset:not([disabled])').waitFor(); }, bar = (kind) => page.locator(`[data-content-editor=${kind}] [data-save-state]`).innerText();
const catalogRow = async (key) => { await page.goto(`/studio/catalog?q=${key}`); const row = page.locator(`[data-catalog-row="goods/${key}--en"]`); await row.waitFor(); return row.innerText(); };

before(async () => {
  desk = await openDesk({ appEnv: counted }); ({ stack, page, rows } = desk); hooks = stack.gateway.hooks; page.on('pageerror', (error) => console.log('pageerror', error.message));
  await desk.newSeries({ key: 'vis-en', name: '보이기 시험', learning: 'ko', explanation: 'en', own: 'Visible series' }); await desk.openImport({ series: 'vis-en', price: '3.99' });
  const files = [1, 2, 3, 4].map((n) => ({ name: `Vis_Vol${n}.pdf`, mimeType: 'application/pdf', buffer: testPdf(`Vis_Vol${n}`, 10 + n) }));
  await desk.put([...files, desk.csvOf(files.map((one, at) => [one.name, at + 1, `Visible volume ${at + 1}`, 'TEST ONLY.', '', shopUrl(`vis-${at + 1}`), '3 4']))]); await desk.states('ready', 4); await page.getByRole('button', { name: '4개를 초안으로 저장' }).click(); await desk.states('done', 4);
}, { timeout: 180_000 });
after(() => desk?.close());
afterEach(async (context) => { if (hooks) { hooks.before = null; hooks.after = null; } if (context.passed === false) await page?.screenshot({ path: join(stack.work, `${context.name.slice(0, 6)}.png`), fullPage: true }).catch(() => {}); });

test('VIS-01 product information alone: the panel says that nobody will see it, the numbers are told apart, and no empty product appears', async () => {
  await page.goto('/studio/goods'); const cancel = page.getByRole('button', { name: '고르기 취소' }); if (await cancel.isVisible()) await cancel.click();
  const box = (name) => page.locator(`[data-goods="${name}"] input`); await box('item/vis-en-01').check(); await page.getByRole('button', { name: '상품 1개 · 시리즈 정보 1개 공개…' }).click();
  assert.match(await page.locator('[data-goods-publish] [data-unseen]').innerText(), /Visible volume 1[\s\S]*공개된 PDF 판본이 없어|공개된 PDF 판본이 없어/); await shot('item-only');
  await page.getByRole('button', { name: '상품 1개 · 시리즈 정보 1개 지금 공개' }).click(); await page.getByRole('status').filter({ hasText: '상품 1개 · 시리즈 정보 1개를 공개했습니다. 다만 1개는 아직 방문자에게 보이지 않습니다.' }).waitFor();
  const pictures = [(await live('item', 'vis-en-01')).cover_media]; await gone(1, pictures);
  await page.locator('[data-goods="item/vis-en-01"] [data-unseen-line]').waitFor(); await openItem(1); assert.match(await bar('item'), /공개된 내용과 같습니다\. 공개된 PDF 판본이 없어/); assert.match(await catalogRow('vis-en-01'), /초안/);
  // With its edition it is there.
  await page.goto('/studio/goods'); await box('pdf/vis-en-01--en').check(); await page.getByRole('button', { name: 'PDF 판본 1개 공개…' }).click(); assert.equal(await page.locator('[data-unseen]').count(), 0); await page.getByRole('button', { name: 'PDF 판본 1개 지금 공개' }).click(); await page.getByRole('status').filter({ hasText: 'PDF 판본 1개를 공개했습니다. 홈페이지에 바로 반영됩니다.' }).waitFor();
  assert.equal(await status('/en/products/vis-en-01'), 200);
  for (const n of [2, 3, 4]) await box(`pdf/vis-en-0${n}--en`).check(); await page.getByRole('button', { name: '상품 3개 · PDF 판본 3개 공개…' }).click(); await page.getByRole('button', { name: '상품 3개 · PDF 판본 3개 지금 공개' }).click(); await page.getByRole('status').filter({ hasText: '상품 3개 · PDF 판본 3개를 공개했습니다' }).waitFor();
});

test('VIS-02 on sale: the button leads a visitor to the address of that very edition, in a window of its own, and to nowhere once the sale ended', async () => {
  const visitor = desk.visitor, asked = []; await visitor.context().route('https://*.gumroad.com/**', (route) => { asked.push(route.request().url()); return route.fulfill({ status: 200, contentType: 'text/html', body: 'TEST ONLY' }); });
  assert.equal((await visitor.goto('/en/products/vis-en-02')).status(), 200); const button = visitor.locator('main').locator('a[href*="gumroad.com"]').first(); await button.waitFor(); assert.match(await visitor.locator('main').innerText(), /\$3\.99/);
  const hrefs = await visitor.locator('main a[href*="gumroad.com"]').evaluateAll((all) => all.map((one) => new URL(one.href).pathname)); assert.ok(hrefs.length && hrefs.every((path) => path === '/l/vis-2'), hrefs.join());
  const [popup] = await Promise.all([visitor.waitForEvent('popup'), button.click()]); await popup.waitForLoadState(); assert.equal(new URL(popup.url()).pathname, '/l/vis-2'); assert.ok(asked.length >= 1); await popup.close();
  assert.match(await catalogRow('vis-en-02'), /판매 중[\s\S]*Gumroad · \$3\.99/);
  // Ended, without an address: visitors and the list say the same.
  await page.goto('/studio/goods/pdf/vis-en-02--en'); await page.locator('[data-content-editor] fieldset:not([disabled])').waitFor(); await page.locator('[data-field="shared.sale_state"] select').selectOption('ended'); await page.locator('[data-field="shared.sale_url"] input').fill(''); await page.getByRole('button', { name: '초안 저장' }).click(); await page.locator('[data-save-state=saved]').waitFor();
  assert.match(await catalogRow('vis-en-02'), /판매 중[\s\S]*Gumroad/, 'a draft does not change what is told of the sale now');
  await page.goto('/studio/goods/pdf/vis-en-02--en'); await page.getByRole('button', { name: '공개하기…' }).click(); await page.getByRole('button', { name: '지금 공개' }).click(); await page.locator('[data-publish-panel]').waitFor({ state: 'hidden' });
  await page.waitForFunction(async () => !(await (await fetch('/en/products/vis-en-02')).text()).includes('l/vis-2'), null, { timeout: 20_000, polling: 500 }); await visitor.goto('/en/products/vis-en-02'); assert.equal(await visitor.locator('main a[href*="gumroad.com/l/vis-2"]').count(), 0); assert.match(await visitor.locator('main').innerText(), /no longer|ended/i);
  const told = await catalogRow('vis-en-02'); assert.match(told, /판매 종료[\s\S]*구매 주소 없음/); await shot('catalog-ended'); await page.getByLabel('판매', { exact: true }).selectOption('nolink'); await page.locator('[data-catalog-row="goods/vis-en-02--en"]').waitFor(); await page.getByLabel('판매', { exact: true }).selectOption('stopped'); await page.locator('[data-catalog-row="goods/vis-en-02--en"]').waitFor({ state: 'detached' });
});

test('VIS-03 the product alone taken back: its edition stays public by itself, and no visitor learns anything of it; Studio says so everywhere', async () => {
  const pictures = [(await live('item', 'vis-en-03')).cover_media, ...(await live('pdf', 'vis-en-03--en')).page_media]; assert.ok((await visible()).includes('vis-en-03'));
  await openItem(3); await page.getByRole('button', { name: '비공개로 바꾸기…' }).click(); assert.match(await page.locator('[data-hide-panel]').innerText(), /공개된 PDF 판본 1개[\s\S]*영어 PDF/); await shot('hide-panel');
  await page.getByRole('button', { name: '상품만 비공개' }).click(); await page.getByRole('button', { name: '다시 보이기' }).waitFor(); assert.deepEqual(await shownOf('vis-en-03'), { item: 'hidden', pdf: 'shown' }); await gone(3, pictures);
  const text = await bar('item'); assert.match(text, /비공개 · 방문자에게 보이지 않습니다\. 다시 보이면/); assert.doesNotMatch(text, /공개된 내용과 같/);
  await page.goto('/studio/goods/pdf/vis-en-03--en'); assert.match(await bar('pdf'), /상품이 비공개라 방문자에게 보이지 않습니다/); assert.match(await catalogRow('vis-en-03'), /비공개/);
  await openItem(3); await page.getByRole('button', { name: '다시 보이기' }).click(); await page.getByRole('button', { name: '비공개로 바꾸기…' }).waitFor(); assert.equal(await status('/en/products/vis-en-03'), 200);
});

test('VIS-04 product and edition in one step: a shared picture stays for the other product, the versions stay, a step that fails is named and nobody sees anything', async () => {
  const mine = (await live('pdf', 'vis-en-03--en')).page_media, other = (await live('pdf', 'vis-en-04--en')).page_media, versions = async () => (await rows(`select count(*)::int as n from private.content_versions`))[0].n;
  await stack.db.query(`begin; set local session_replication_role = replica; update private.content_versions set content = jsonb_set(content, '{shared,page_media}', '${JSON.stringify([...other, mine[0]])}') where kind = 'pdf' and key = 'vis-en-04--en' and state = 'published'; commit`);
  const before = await versions(); await openItem(3); await page.getByRole('button', { name: '비공개로 바꾸기…' }).click(); await page.getByRole('button', { name: '상품과 PDF 판본 1개 모두 비공개' }).click(); await page.getByRole('button', { name: '다시 보이기' }).waitFor();
  assert.deepEqual(await shownOf('vis-en-03'), { item: 'hidden', pdf: 'hidden' }); assert.equal(await versions(), before); assert.deepEqual(await shownOf('vis-en-04'), { item: 'shown', pdf: 'shown' }); await page.locator('[data-picture-state="clear"]').waitFor();
  await gone(3, [mine[1]]); assert.equal((await fetch(address(mine[0]))).status, 200, 'shown by volume 4 as well'); assert.equal(await status('/en/products/vis-en-04'), 200); await shot('hidden-both');
  // Shown again alone it is not seen yet, and Studio says why.
  await page.getByRole('button', { name: '다시 보이기' }).click(); await page.getByRole('button', { name: '비공개로 바꾸기' }).waitFor(); assert.match(await bar('item'), /공개된 PDF 판본이 없어/); assert.equal(await status('/en/products/vis-en-03'), 404);
  // The second step fails: the product is out of sight all the same.
  let n = 0; hooks.before = (method, path) => (path.endsWith('/rpc/studio_content_show') && (n += 1) > 1 ? 'drop' : null);
  await openItem(4); await page.getByRole('button', { name: '비공개로 바꾸기…' }).click(); await page.getByRole('button', { name: '상품과 PDF 판본 1개 모두 비공개' }).click(); await page.locator('[data-left]').filter({ hasText: 'vis-en-04--en' }).waitFor(); hooks.before = null;
  assert.deepEqual(await shownOf('vis-en-04'), { item: 'hidden', pdf: 'shown' }); assert.equal(await status('/en/products/vis-en-04'), 404); await page.getByRole('button', { name: '다시 보이기' }).waitFor(); assert.equal(await page.locator('[data-left]').count(), 1, 'it stays to be read');
});

const mediaRow = async (id, query = '') => { await page.goto(`/studio/media?open=${id}${query}`); const row = page.locator(`[data-media="${id}"]`); await row.waitFor(); return row; };
test('VIS-05 the pictures of a hidden product are “비공개” in 미디어, closed to visitors, and still cannot be put away; shown again they are “공개 중”', async () => {
  const cover = (await live('item', 'vis-en-03')).cover_media, inner = (await live('pdf', 'vis-en-03--en')).page_media, pictures = [cover, ...inner], state = async (id) => (await mediaRow(id)).getAttribute('data-media-state');
  // VIS-04 left the edition hidden and the product shown: nobody sees it, and the list says so.
  for (const id of pictures) assert.equal(await state(id), 'hidden');
  await page.goto('/studio/goods/pdf/vis-en-03--en'); await page.getByRole('button', { name: '다시 보이기' }).click(); await page.getByRole('button', { name: '비공개로 바꾸기' }).waitFor();
  for (const id of pictures) { assert.equal(await state(id), 'public'); assert.equal(await status(`/api/media/${id}/original`), 200); }
  for (const both of [false, true]) {
    await openItem(3); await page.getByRole('button', { name: '비공개로 바꾸기…' }).click(); await page.getByRole('button', { name: both ? /모두 비공개/ : '상품만 비공개' }).click(); await page.getByRole('button', { name: '다시 보이기' }).waitFor();
    for (const id of pictures) {
      const row = await mediaRow(id); assert.equal(await row.getAttribute('data-media-state'), 'hidden'); assert.match(await row.locator('[data-media-uses]').innerText(), /vis-en-03(--en)?\s*비공개/);
      assert.equal(await row.getByRole('button', { name: '보관' }).isDisabled(), true); assert.equal(await row.locator('[role=alert]').count(), 0, 'no public copy is left');
      for (const size of ['original', '320']) assert.equal(await status(`/api/media/${id}/${size}`), 404); assert.notEqual((await fetch(address(id))).status, 200); assert.notEqual((await fetch(`${gatewayUrl}/storage/v1/object/public/content-media/${id}/original.webp`)).status, 200);
    }
    if (!both) await shot('media-hidden');
    await openItem(3); await page.getByRole('button', { name: '다시 보이기' }).click(); await page.getByRole('button', { name: /^비공개로 바꾸기/ }).waitFor();
  }
  await page.goto('/studio/goods/pdf/vis-en-03--en'); await page.getByRole('button', { name: '다시 보이기' }).click(); await page.getByRole('button', { name: '비공개로 바꾸기' }).waitFor(); for (const id of pictures) assert.equal(await state(id), 'public');
});

test('VIS-06 a version whose picture was put away cannot be brought back until the picture is; the room is read from lists and nothing is changed', async () => {
  const old = (await live('item', 'vis-en-04')).cover_media; await openItem(4);
  const other = (await live('item', 'vis-en-02')).cover_media; // a picture two products share
  await rows(`with v as (select id, content from private.content_versions where kind = 'item' and key = 'vis-en-04' and state = 'published' limit 1) insert into private.content_versions (kind, key, version, state, content, publish_at, based_on) select 'item', 'vis-en-04', 99, 'published', jsonb_set(v.content, '{shared,cover_media}', to_jsonb($1::text)), now(), v.id from v`, [other]);
  const row = await mediaRow(old); assert.equal(await row.getAttribute('data-media-state'), 'unused'); await row.getByRole('button', { name: '보관' }).click(); await page.getByText('저장 공간은 줄지 않습니다').first().waitFor().catch(() => {});
  assert.equal((await rows('select archived from private.media_files where id = $1', [old]))[0].archived, true);
  const shared = await mediaRow(other); assert.match(await shared.locator('[data-media-uses]').innerText(), /vis-en-02[\s\S]*vis-en-04|vis-en-04[\s\S]*vis-en-02/);
  const restore = async () => { await openItem(4); await page.getByRole('button', { name: /이전 버전/ }).click(); const all = page.locator('ol > li', { has: page.getByRole('button', { name: '이 버전을 새 초안으로' }) }); for (const one of await page.locator('ol > li > details > summary').all()) await one.click(); return all; };
  await restore(); const closed = page.locator('li', { has: page.locator('[data-away]') }); assert.equal(await closed.getByRole('button', { name: '이 버전을 새 초안으로' }).first().isDisabled(), true);
  const back = await mediaRow(old, '&state=archived'); assert.equal(await back.getAttribute('data-media-state'), 'archived'); assert.equal(await status(`/api/media/${old}/original`), 404);
  const before = [stack.gateway.files.size, stack.gateway.shared.size]; stack.gateway.files.set('00000000-0000-4000-8000-0000000000aa/original.webp', { body: Buffer.alloc(2048), type: 'image/webp' });
  await page.goto('/studio/media?q=nothing-has-this-name'); await page.locator('[data-media-list]').waitFor(); await page.waitForTimeout(600); const at = stack.gateway.log.length; await page.getByRole('button', { name: '실제 용량 확인' }).click(); await page.locator('[data-room-whole]').filter({ hasText: /[KM]B/ }).waitFor();
  const whole = [...stack.gateway.files.values(), ...stack.gateway.shared.values()].reduce((sum, one) => sum + one.body.length, 1000 + 1000 + 2300 * 1000), said = await page.locator('[data-room-whole]').innerText(); assert.equal(said, whole >= 1024 ** 2 * 0.9995 ? `${(whole / 1024 ** 2).toFixed(1)}MB` : `${Math.round(whole / 1024)}KB`);
  assert.match(await page.locator('[data-room=strays]').innerText(), /2KB[\s\S]*파일 1개 · 마지막/); for (const name of ['originals', 'sizes', 'copies', 'videos', 'archived', 'unused']) assert.match(await page.locator(`[data-room=${name}] small`).innerText(), /^파일 \d+개$/, 'measured: no word of an estimate'); assert.deepEqual(stack.gateway.log.slice(at).filter((line) => line.includes('/storage/') && !/list-v2|\/bucket/.test(line)), [], 'no file is opened');
  await page.locator('[data-room-parts] summary').click(); const part = async (name) => (await page.locator(`[data-room-group=${name}]`).innerText()).replace(/\s+/g, ' '); assert.match(await part('other'), /2\.2MB 파일 2,301개.*무료 교재 미리보기 그림 2\.2MB · 2,300개/); assert.match(await part('unsorted'), /1KB 파일 1개 from-elsewhere 1KB · 1개/); assert.match(await part('whole'), new RegExp(said.replace('.', '\\.')));
  for (const width of [320, 390, 768, 1280]) { await page.setViewportSize({ width, height: 900 }); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), String(width)); assert.ok((await page.locator('[data-room-parts] summary').boundingBox()).height >= 44); if (width === 390) await shot('media-room-390'); } await page.setViewportSize({ width: 1280, height: 900 }); await shot('media-room');
  stack.gateway.files.delete('00000000-0000-4000-8000-0000000000aa/original.webp'); assert.deepEqual([stack.gateway.files.size, stack.gateway.shared.size], before);
  await (await mediaRow(old, '&state=archived')).getByRole('button', { name: '다시 쓰기' }).click(); await page.waitForFunction((id) => !document.querySelector(`[data-media="${id}"]`), old); await restore(); assert.equal(await page.locator('[data-away]').count(), 0);
  await page.getByRole('button', { name: '이 버전을 새 초안으로' }).last().click(); await page.waitForTimeout(1200); assert.equal((await rows(`select content #>> '{shared,cover_media}' as cover from private.content_versions where key = 'vis-en-04' and kind = 'item' and state = 'draft'`))[0]?.cover, old);
});

test('VIS-07 one video for three products: chosen in each editor, sent only when it is played, and to nobody once the last product that shows it is closed', async () => {
  const film = readFileSync(join(process.cwd(), 'public/portfolio/scene-surf-360.af356d34.mp4')), pick = async (field, name) => { await field.getByRole('button', { name: /파일 고르기|다른 파일로/ }).click(); await field.locator('ul button', { hasText: name }).click(); };
  await page.goto('/studio/media'); await page.locator('[data-media-list]').waitFor(); await page.waitForTimeout(500); await page.locator('[data-media-upload] input[type=file]').setInputFiles({ name: 'page.mp4', mimeType: 'video/mp4', buffer: film }); await page.locator('[data-media-upload]').getByRole('button', { name: '올리기', exact: true }).click(); await page.locator('[data-media]', { hasText: 'page.mp4' }).waitFor();
  const [{ id }] = await rows(`select id from private.media_files where name = 'page.mp4'`), file = `/api/media/${id}/original`, state = async () => (await mediaRow(id)).getAttribute('data-media-state'); assert.equal(await state(), 'unused'); assert.equal(await status(file), 404);
  const publish = async () => { await page.getByRole('button', { name: '공개하기…' }).click(); await page.locator('[data-publish-panel]').getByRole('button', { name: '지금 공개' }).click(); await page.locator('[data-publish-panel]').waitFor({ state: 'hidden' }); await page.waitForLoadState('networkidle'); };
  const without = await (await fetch(`${appUrl}/en/products/vis-en-01`)).text(); assert.ok(!without.includes('<video') && !without.includes('data-product-video'));
  // The registration screen: in its step for pictures, kept by all four ways of editing.
  await page.goto('/studio/register?edit=vis-en-01--en'); await page.locator('[data-register]').waitFor(); await page.waitForTimeout(600); const turn = (name) => page.getByRole('group', { name: '편집 방식' }).getByRole('button', { name }).click(); await turn('전체 편집'); const mine = page.locator('[data-field="item.video_media"]'); assert.equal(await page.locator('[data-field="item.video_poster_media"]').count(), 0); await pick(mine, 'page.mp4'); await page.locator('[data-field="item.video_poster_media"]').waitFor();
  for (const way of ['표 형식', '단계별', '전체 편집']) await turn(way); assert.equal(await mine.locator('ul li').count(), 1); await shot('register-video'); await page.getByRole('button', { name: '초안 저장' }).click(); await page.locator('[data-register-state]').filter({ hasText: '모두 저장됨' }).waitFor(); assert.equal(await state(), 'draft'); assert.equal(await status(file), 404, 'a draft opens nothing');
  await openItem(1); await publish(); for (const [n, address] of [[2, null], [0, '/studio/texts/product/diary-000043']]) { if (address) { await page.goto(address); await page.locator('[data-content-editor] fieldset:not([disabled])').waitFor(); } else await openItem(n); await pick(page.locator('[data-field="shared.video_media"]'), 'page.mp4'); await page.getByRole('button', { name: '초안 저장' }).click(); await page.locator('[data-save-state=saved]').waitFor(); await publish(); }
  assert.equal(await state(), 'public'); assert.equal(await page.locator('[data-media-uses] li').count(), 3);
  const visitor = desk.visitor, asked = []; visitor.on('request', (one) => { if (one.url().includes(file)) asked.push(one.url()); });
  for (const [path, head] of [['/en/products/vis-en-01', 'Watch the video'], ['/products/vis-en-01', '영상으로 보기'], ['/ja/products/vis-en-02', '動画で見る'], ['/products/diary-000043', '영상으로 보기'], ['/ja/products/diary-000043', '動画で見る']]) {
    for (let n = 0; n < 2; n += 1) await visitor.goto(path); const box = visitor.locator('[data-product-video]'); await box.scrollIntoViewIfNeeded(); assert.equal(await box.locator('h2').innerText(), head, path);
    assert.deepEqual(await box.locator('video').evaluate((one) => [one.preload, one.autoplay, one.controls, one.playsInline, !!one.poster]), ['none', false, true, true, true], path); await visitor.waitForTimeout(300); assert.deepEqual(asked, [], 'nothing of the video before it is played');
  }
  await visitor.locator('[data-product-video] video').evaluate((one) => { one.muted = true; return one.play(); }); await visitor.waitForFunction(() => document.querySelector('[data-product-video] video').currentTime > 0.2); assert.ok(asked.length > 0);
  // As Safari begins: two bytes, and the length of the whole.
  const first = await fetch(appUrl + file, { headers: { Range: 'bytes=0-1' } }); assert.deepEqual([first.status, first.headers.get('content-range'), first.headers.get('content-type'), first.headers.get('accept-ranges')], [206, `bytes 0-1/${film.length}`, 'video/mp4', 'bytes']);
  assert.equal(await status('/en/products/vis-en-03'), 200); assert.equal(await visitor.goto('/en/products/vis-en-03').then(() => visitor.locator('[data-product-video]').count()), 0);
  // One product after the other is closed: the video goes with the last.
  for (const n of [1, 2]) { await openItem(n); await page.getByRole('button', { name: /^비공개로 바꾸기/ }).click(); await page.getByRole('button', { name: '상품만 비공개' }).click(); await page.getByRole('button', { name: '다시 보이기' }).waitFor(); assert.equal(await status(file), 200, 'another product shows it'); }
  await rows(`update public.products set status = 'draft' where slug = 'diary-000043'`); // past Studio, so the kept page is not made anew: only the file is asked for
  for (const headers of [{}, { Range: 'bytes=0-1' }]) assert.equal((await fetch(appUrl + file, { headers })).status, 404, 'a product row taken back'); assert.equal(await state(), 'hidden'); assert.equal(await page.locator(`[data-media="${id}"]`).getByRole('button', { name: '보관' }).isDisabled(), true);
  assert.equal(await page.evaluate((path) => fetch(path).then((answer) => answer.status), file), 200, 'the operator still sees it');
  await rows(`update public.products set status = 'published' where slug = 'diary-000043'`); assert.equal(await status(file), 200);
  await page.goto('/studio/texts/product/diary-000043'); await page.getByRole('button', { name: '비공개로 바꾸기' }).click(); await page.getByRole('button', { name: '다시 보이기' }).waitFor(); assert.equal(await status(file), 404, 'hidden in Studio');
});

test('VIS-08 visits: a product made in Studio counts once it is public; a hidden one, its preview and the browser of the operator never do', async () => {
  const sent = [], tracker = readFileSync(join(process.cwd(), 'tests/support/vendor/umami-script.js'), 'utf8'), cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
  const outside = [], listen = async (context) => { await context.route((url) => url.hostname !== '127.0.0.1' && url.protocol.startsWith('http'), (route) => { outside.push(route.request().url()); return route.abort(); }); await context.route(`${collector}/script.js`, (route) => route.fulfill({ contentType: 'application/javascript', body: tracker })); await context.route('http://127.0.0.1:45999/**/api/send', (route) => { if (route.request().method() === 'POST') sent.push(route.request().postDataJSON().payload.url.slice(appUrl.length)); return route.fulfill({ status: 200, headers: cors, json: {} }); }); };
  const fresh = await desk.browser.newContext({ baseURL: appUrl }), reader = await fresh.newPage(); await listen(fresh);
  const open = async (tab, path) => { await tab.goto(path); await tab.waitForTimeout(700); return sent.splice(0); };
  for (const path of ['/en/products/vis-en-03', '/products/vis-en-03', '/ja/products/vis-en-03']) { await fetch(appUrl + path); assert.deepEqual(await open(reader, path), [path]); }
  assert.equal(await status('/en/products/vis-en-01'), 404); assert.deepEqual(await open(reader, '/en/products/vis-en-01'), []);
  // The operator: taken out by opening Studio, and counted only by choice.
  await listen(page.context()); await page.goto('/studio/analytics'); const device = page.locator('[data-visit-device]'); await page.locator('[data-visit-device=off]').waitFor(); assert.match(await device.innerText(), /이 기기는 세지 않습니다/);
  assert.match(await page.locator('[data-analytics-now]').innerText(), /로컬 시험/); const counts = await page.locator('[data-analytics-languages] tbody tr').allInnerTexts(); assert.equal(counts.length, 3); for (const line of counts) assert.ok(Number(/(\d+)개/.exec(line)[1]) > 8, line); await shot('analytics');
  assert.deepEqual(await open(page, '/en/products/vis-en-03'), []);
  await page.goto('/studio/analytics'); await device.getByRole('button', { name: '이 기기도 세기' }).click(); await page.locator('[data-visit-device=on]').waitFor(); await page.goto('/studio'); assert.deepEqual(await open(page, '/en/products/vis-en-03'), ['/en/products/vis-en-03'], 'the choice is kept');
  await page.goto('/studio/analytics'); await device.getByRole('button', { name: '이 기기의 방문 통계 제외' }).click(); await page.locator('[data-visit-device=off]').waitFor(); assert.deepEqual(await open(page, '/en/books'), []);
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/studio/analytics'); await device.waitFor(); await shot('analytics-390'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)); assert.ok((await device.getByRole('button').boundingBox()).height >= 44); await page.setViewportSize({ width: 1280, height: 900 });
  await fresh.close(); assert.deepEqual(outside, [], 'nothing is asked of anybody outside');
});
