// The three most serious defects of Studio (P0-01 to P0-03), with real Auth, PostgREST and PostgreSQL 17: nothing goes public that was not
// chosen and agreed to; what the import says is what is stored; a hidden product's pictures are told as gone only when they are.
// Synthetic PDFs and invented sales addresses only. See README.md.
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { join } from 'node:path';
import { testPdf } from '../support/pdf.mjs';
import { openDesk } from './goods-desk.mjs';
import { appUrl, gatewayUrl } from './stack.mjs';

let desk, stack, page, rows, hooks;
const shopUrl = (name) => `https://example-shop.gumroad.com/l/${name}`, shot = async (name) => { if (process.env.COCONENNE_SHOTS) await page.screenshot({ path: join(process.env.COCONENNE_SHOTS, `${name}.jpg`), type: 'jpeg', quality: 84, fullPage: true }); };
const file = (name, pages = 12) => ({ name, mimeType: 'application/pdf', buffer: testPdf(name, pages) });
const status = async (path) => (await fetch(appUrl + path, { redirect: 'manual' })).status;
const count = async (kind, key) => (await rows(`select count(*)::int as n from private.content_versions where kind = $1 and key like $2`, [kind, key]))[0].n;
const publicKeys = async (key) => (await rows(`select i.kind || '/' || i.key as name from private.content_items i cross join lateral private.content_current(i.kind, i.key) v where v.id is not null and i.key like $1 order by 1`, [key])).map(({ name }) => name);
const calls = (name) => stack.gateway.log.filter((line) => line === `POST /rest/v1/rpc/${name}`).length;
const said = (text) => page.locator('[data-goods-board] > [role=status]').filter({ hasText: text }).waitFor();
/** Safari's engine makes JPEG pictures, the others WebP: the address is taken from the stored file. */
const address = (id) => `${gatewayUrl}/storage/v1/object/public/shop-pictures/media/${id}/${[...stack.gateway.files.keys()].find((name) => name.includes(`${id}/original.`)).split('/').at(-1)}`;
/** Opens the panel for n goods. When a newer list arrives meanwhile the panel locks itself and asks to look again: then it is opened again, as a person would. */
const ask = async (n) => { for (let turn = 0; turn < 5; turn += 1) { await page.locator(`[data-publish-ask="${n}"]`).click(); await page.waitForLoadState('networkidle'); if (await page.locator(`[data-publish-go="${n}"]`).isEnabled()) return; } assert.fail('the list never came to rest'); };
const agree = async (n) => { for (let turn = 0; turn < 5; turn += 1) { await ask(n); if (await page.locator(`[data-publish-go="${n}"]`).click({ timeout: 2000 }).then(() => true, () => false)) return; } assert.fail('it could not be pressed'); };
const row = (name) => page.locator(`[data-import-row="${name}"]`);
/** Volumes of a series, saved as drafts and nothing more. */
async function drafts(series, from, n, save = true) {
  await desk.openImport({ series, price: '3.99' });
  const files = Array.from({ length: n }, (_, at) => file(`${series}_Vol${from + at}.pdf`, 12 + from + at));
  await desk.put([...files, desk.csvOf(files.map((one, at) => [one.name, from + at, `${series} volume ${from + at}`, 'TEST ONLY.', '', shopUrl(`${series}-${from + at}`), '3 4']))]);
  await desk.states('ready', n);
  if (save) { await page.getByRole('button', { name: `${n}개를 초안으로 저장` }).click(); await desk.states('done', n); }
  return files;
}

before(async () => { desk = await openDesk(); ({ stack, page, rows } = desk); hooks = stack.gateway.hooks; }, { timeout: 120_000 });
after(() => desk?.close());
afterEach(async (context) => { await page?.unrouteAll({ behavior: 'ignoreErrors' }); if (hooks) { hooks.before = null; hooks.after = null; } if (context.passed === false) await page?.screenshot({ path: join(stack.work, `${context.name.slice(0, 7)}.png`), fullPage: true }).catch(() => {}); });

test('SAFE-01 what was just registered is chosen, older drafts are not; the panel names each one, and only those go public', async () => {
  await desk.newSeries({ key: 'old', name: '예전 시리즈', learning: 'ko', explanation: 'en', own: 'Old series' }); await drafts('old', 1, 3);
  await desk.newSeries({ key: 'new', name: '새 시리즈', learning: 'ko', explanation: 'en', own: 'New series' }); await drafts('new', 1, 2);
  await page.getByRole('link', { name: '방금 저장한 2개 확인하고 공개하기' }).click(); await page.waitForURL('**/studio/goods');
  await page.locator('[data-just-made]').waitFor(); assert.match(await page.locator('[data-just-made]').innerText(), /전부터 있던 다른 초안은 고르지 않았습니다/);
  assert.deepEqual((await page.locator('[data-goods]:has(input:checked)').evaluateAll((list) => list.map((one) => one.dataset.goods))).sort(), ['collection/new', 'item/new-01', 'item/new-02', 'pdf/new-01--en', 'pdf/new-02--en']);
  assert.equal(await page.getByRole('button', { name: /모두 고르기/ }).count(), 0, 'no button chooses everything');
  await ask(5);
  const panel = page.locator('[data-goods-publish]'); assert.equal(await panel.locator('[data-publish-row]').count(), 5);
  assert.match(await panel.locator('[data-publish-row="pdf/new-02--en"]').innerText(), /새 시리즈 2권[\s\S]*2권[\s\S]*영어 PDF[\s\S]*\$3\.99/); assert.match(await panel.innerText(), /모두 5개[\s\S]*함께 공개되는 것[\s\S]*시리즈 정보 1개/); assert.doesNotMatch(await panel.innerText(), /예전 시리즈/);
  await shot('publish-exact');
  // Two presses in the same moment are one request.
  const before = calls('studio_goods_publish');
  await panel.locator(`[data-publish-go="5"]`).evaluate((button) => { button.click(); button.click(); }); await page.locator(`[data-published="5"]`).filter({ hasText: '공개했습니다' }).waitFor();
  assert.equal(calls('studio_goods_publish') - before, 1);
  assert.equal((await publicKeys('new%')).length, 5); assert.deepEqual(await publicKeys('old%'), []); assert.equal(await status('/en/products/old-01'), 404); assert.equal(await status('/en/products/new-01'), 200);
  await page.reload(); await page.locator('[data-goods="item/old-01"]').waitFor(); assert.equal(await page.locator('[data-goods] input:checked').count(), 0, 'and next time nothing is');
});

test('SAFE-02 what changed after it was shown stops all of it, on the server; a list with a draft that was not agreed to is refused', async () => {
  await drafts('new', 3, 2); await page.goto('/studio/goods');
  await ask(4);
  await rows(`update private.content_versions set revision = revision + 1 where kind = 'pdf' and key = 'new-04--en'`); // another window saved it
  const before = calls('studio_goods_publish'); await page.locator(`[data-publish-go="4"]`).click(); await said('확인한 뒤에 공개할 내용이 달라졌습니다');
  assert.equal(calls('studio_goods_publish'), before, 'the database was not even asked'); assert.equal((await publicKeys('new-03%')).length + (await publicKeys('new-04%')).length, 0);
  // The same request with an older, ready draft added to it on its way.
  const [older] = await rows(`select id, revision from private.content_versions where kind = 'pdf' and key = 'old-01--en'`); let changed = 0;
  await page.route('**/studio/goods', async (route) => { const body = route.request().postData() ?? ''; if (route.request().method() !== 'POST' || !body.startsWith('[[{"name"')) return route.continue(); changed += 1; const list = JSON.parse(body); list[0].push({ name: 'pdf/old-01--en', id: older.id, revision: Number(older.revision), picked: false }); return route.continue({ postData: JSON.stringify(list) }); });
  await page.locator('[data-goods="pdf/new-03--en"] input:checked').waitFor();
  await agree(4); await said('확인한 뒤에 공개할 내용이 달라졌습니다');
  assert.equal(changed, 1); assert.deepEqual(await publicKeys('old%'), []); assert.deepEqual(await publicKeys('new-03%'), []);
  await page.unroute('**/studio/goods');
});

test('SAFE-03 the answer to a publication gets lost: what is public is read, not guessed; pressed again it is not done twice', async () => {
  await page.reload(); await page.locator('[data-goods="pdf/new-03--en"] input:checked').waitFor();
  // Lost between the database and the site: the site looks and finds it done.
  hooks.after = (method, path) => (path.endsWith('/studio_goods_publish') ? 'drop' : null);
  await agree(4); await page.locator(`[data-published="4"]`).filter({ hasText: '공개했습니다' }).waitFor(); hooks.after = null;
  assert.equal((await publicKeys('new-0%')).length, 8);
  // Lost before the database did anything: nothing is public, and that is what is said.
  await drafts('new', 5, 1); await page.goto('/studio/goods'); hooks.before = (method, path) => (path.endsWith('/studio_goods_publish') ? 'drop' : null);
  await agree(2); await said('요청을 처리하지 못했습니다'); assert.deepEqual(await publicKeys('new-05%'), []); hooks.before = null;
  // Lost between the site and the browser, and no look is possible: not known, until somebody can look.
  await page.locator('[data-goods="pdf/new-05--en"] input:checked').waitFor(); let cut = 0;
  await page.route('**/studio/goods', async (route) => { if (route.request().method() !== 'POST' || cut > 1) return route.continue(); cut += 1; if (cut === 1) await route.fetch(); return route.abort(); });
  await agree(2); await said('공개되었는지도 확인하지 못했습니다');
  const versions = await count('pdf', 'new-05%'); await page.getByRole('button', { name: '결과 확인하기' }).click(); await page.locator(`[data-published="2"]`).filter({ hasText: '공개했습니다' }).waitFor();
  await page.unroute('**/studio/goods'); assert.equal(await count('pdf', 'new-05%'), versions); assert.equal((await publicKeys('new-05%')).length, 2);
});

test('SAFE-04 the import says what is stored: part of it, nothing, all of it after a lost answer, or not known; a retry adds nothing twice', async () => {
  const files = await drafts('new', 6, 3, false), [a, b, c] = files.map(({ name }) => name);
  // a: its second picture cannot be sent. b: saved, but the answer is lost. c: no picture at all.
  let turn = 0; const puts = () => stack.gateway.log.filter((line) => line.startsWith('PUT ') && line.includes('/content-media/')).length;
  const at = async () => (await page.locator('[data-import-row][data-state="working"]').getAttribute('data-import-row').catch(() => null));
  const seen = new Set(); let lost = 0;
  hooks.before = async (method, path) => { const id = method === 'PUT' && /content-media\/([0-9a-f-]{36})\//.exec(path)?.[1]; if (!id) return null; const name = await at(); if (name === c) return 'drop'; if (name !== a) return null; seen.add(id); return [...seen].indexOf(id) >= 1 ? 'drop' : null; };
  hooks.after = (method, path) => { if (path.endsWith('/studio_goods_add')) { turn += 1; if (turn === 1) { lost += 1; return 'drop'; } } return null; };
  await page.getByRole('button', { name: '3개를 초안으로 저장' }).click();
  await desk.states('failed', 2); await desk.states('done', 1); hooks.before = null; hooks.after = null;
  assert.equal(lost, 1); assert.equal(await row(b).getAttribute('data-result'), 'success'); assert.match(await row(b).innerText(), /서버에서 확인했습니다/);
  assert.equal(await row(a).getAttribute('data-result'), 'partial'); assert.match(await row(a).innerText(), /일부만 저장됨 · 그림 1\/3장, 상품 초안 없음/); assert.match(await row(a).innerText(), /그림 올리기에서 멈춤/);
  assert.equal(await row(c).getAttribute('data-result'), 'failure'); assert.match(await row(c).innerText(), /실패 · 저장된 것 없음/);
  assert.match(await page.locator('[data-import-count]').innerText(), /초안 저장 1 · 일부만 저장 1 · 실패 1/); await shot('import-results');
  assert.deepEqual([await count('item', 'new-06'), await count('item', 'new-07'), await count('item', 'new-08')], [0, 1, 0], 'and so it is in the database');
  // The window is closed and opened again: the unfinished ones are named, the saved one is not; the picture that is stored is not sent again.
  await page.goto('/studio/goods/import'); const left = page.locator('[data-unfinished]'); await left.waitFor(); assert.match(await left.innerText(), /2개 있습니다/); assert.ok((await left.innerText()).includes(a) && !(await left.innerText()).includes(b)); await shot('import-unfinished');
  await desk.openImport({ series: 'new', price: '3.99' }); await desk.put(files); await desk.states('known', 1); await desk.states('ready', 2);
  const before = puts(); await page.getByRole('button', { name: '2개를 초안으로 저장' }).click(); await desk.states('done', 2);
  const sizes = stack.gateway.log.filter((line) => line.startsWith('PUT ') && line.includes([...seen][0])).length; assert.equal(puts() - before, sizes * 5, 'five pictures and not six');
  assert.deepEqual([await count('item', 'new-06'), await count('item', 'new-07'), await count('item', 'new-08'), await count('pdf', 'new-07%')], [1, 1, 1, 1]);
  await page.goto('/studio/goods/import'); await page.getByLabel('등록할 곳').waitFor(); assert.equal(await left.count(), 0);
});

test('SAFE-05 saved or not cannot be read: “not known”, never “failed”; looking later settles it, and no second product is made', async () => {
  await drafts('new', 9, 2, false);
  let added = 0; hooks.after = (method, path) => { if (path.endsWith('/studio_goods_add')) { added += 1; return 'drop'; } return null; };
  hooks.before = (method, path) => (path.endsWith('/rpc/studio_content') && added ? 'drop' : added && path.endsWith('/studio_goods_add') ? 'drop' : null);
  await page.getByRole('button', { name: '2개를 초안으로 저장' }).click(); await desk.states('unsure', 2);
  assert.match(await page.locator('[data-import-count]').innerText(), /실패 0 · 확인 불가 2/); assert.equal(await page.getByRole('button', { name: '실패한 파일만 다시' }).count(), 0, 'not offered for what may be there'); await shot('import-unknown');
  const look = page.getByRole('button', { name: '서버에서 결과 확인' }); await look.waitFor(); // the run and its own last look are over
  hooks.before = null; hooks.after = null; await look.click();
  await desk.states('done', 1); await desk.states('failed', 1); assert.deepEqual([await count('item', 'new-09'), await count('item', 'new-10')], [1, 0], 'one was stored, the other was not');
  await page.getByRole('button', { name: '실패한 파일만 다시' }).click(); await desk.states('done', 2); assert.deepEqual([await count('item', 'new-09'), await count('item', 'new-10'), await count('pdf', 'new-10%')], [1, 1, 1]);
  await desk.publishNew(4);
});

test('SAFE-06 a hidden product: its pictures are told as gone, still there, or not known, each only when it is so; a retry finishes it; the originals stay', async () => {
  await page.waitForLoadState('networkidle'); // the list that came after the last publication
  const cover = async (key) => (await rows(`select content from private.content_versions where kind = 'item' and key = $1 and state = 'published'`, [key]))[0].content.shared.cover_media;
  const open = async (id) => (await fetch(address(id))).status === 200, share = page.locator('[data-picture-share]');
  const settled = (state) => page.locator(`[data-picture-share]:not([data-picture-share="busy"])[data-picture-state="${state}"]`).waitFor();
  const hide = async (key) => { await page.goto(`/studio/goods/item/${key}`); await page.getByRole('button', { name: '비공개로 바꾸기…' }).click(); await page.getByRole('button', { name: '상품만 비공개' }).click(); await page.getByRole('button', { name: '다시 보이기' }).waitFor(); };
  await page.goto('/studio/goods'); await page.waitForFunction(() => document.querySelector('[data-goods-board]') && !document.querySelector('[data-picture-share="busy"], [data-picture-share="waiting"]'));
  const originals = stack.gateway.files.size, one = await cover('new-01'), two = await cover('new-02'), three = await cover('new-03'); assert.ok(await open(one) && await open(two) && await open(three));

  // Taken away and looked at.
  await hide('new-01'); await settled('clear'); assert.match(await share.innerText(), /삭제 확인[\s\S]*남아 있지 않은 것을 확인했습니다[\s\S]*비공개 원본은 지우지 않았습니다/); assert.equal(await open(one), false); await shot('pictures-gone');

  // The storage says yes and deletes nothing.
  hooks.before = (method, path) => (method === 'DELETE' && path.includes('shop-pictures') ? 'keep' : null);
  await hide('new-02'); await settled('failed'); assert.match(await share.innerText(), /삭제 실패[\s\S]*남아 있습니다/); assert.equal(await share.getByRole('alert').count(), 1); assert.equal(await open(two), true); await shot('pictures-failed');
  await page.goto('/studio/goods'); await settled('failed'); // told on the list as well, after another try of its own
  hooks.before = null; await page.getByRole('button', { name: '다시 시도하기' }).click(); await settled('clear'); assert.equal(await open(two), false);

  // Nobody can look: the list of the storage, or the function of the database, does not answer.
  hooks.before = (method, path) => (path.includes('/object/list/shop-pictures') ? 'drop' : null);
  await hide('new-03'); await settled('unknown'); assert.match(await share.innerText(), /확인 불가/);
  hooks.before = (method, path) => (path.endsWith('/rpc/media_share_plan') ? 'drop' : null);
  await page.goto('/studio/goods'); await settled('unknown'); assert.doesNotMatch(await share.innerText(), /삭제 확인/); await shot('pictures-unknown');
  hooks.before = null; await page.getByRole('button', { name: '다시 확인하기' }).click(); await settled('clear'); assert.equal(await open(three), false);
  assert.equal(stack.gateway.files.size, originals, 'no private original was deleted');
});

test('SAFE-07 a picture that another product shows stays; a copy in the network in front of the storage is told', async () => {
  const settled = (state) => page.locator(`[data-picture-share]:not([data-picture-share="busy"])[data-picture-state="${state}"]`).waitFor(), at = address;
  const pages = async (key) => (await rows(`select content from private.content_versions where kind = 'pdf' and key = $1 and state = 'published'`, [key]))[0].content.shared.page_media;
  // Volume 5 shows a page of volume 4 as well.
  const [shared, own] = await pages('new-04--en'), other = await pages('new-05--en');
  await stack.db.query(`begin; set local session_replication_role = replica; update private.content_versions set content = jsonb_set(content, '{shared,page_media}', '${JSON.stringify([...other, shared])}') where kind = 'pdf' and key = 'new-05--en' and state = 'published'; commit`);
  const hide = async (key) => { await page.goto(`/studio/goods/item/${key}`); await page.getByRole('button', { name: '비공개로 바꾸기…' }).click(); await page.getByRole('button', { name: '상품만 비공개' }).click(); await page.getByRole('button', { name: '다시 보이기' }).waitFor(); };
  await hide('new-04'); await settled('clear'); assert.deepEqual([(await fetch(at(shared))).status === 200, (await fetch(at(own))).status === 200], [true, false], 'only what nobody shows any more is taken away');
  hooks.before = (method, path) => (method === 'DELETE' && path.includes('shop-pictures') ? 'edge' : null);
  await hide('new-05'); await settled('clear'); assert.match(await page.locator('[data-picture-share]').innerText(), /전송망에 임시 사본이 남아 있어/); assert.equal((await fetch(at(shared))).status, 200, 'the copy in between still answers'); assert.ok(![...stack.gateway.shared.keys()].some((name) => name.includes(shared)), 'the storage has it no more');
  await shot('pictures-copy');
});
