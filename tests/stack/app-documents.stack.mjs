// Studio → 앱 against real Auth, PostgREST and PostgreSQL 17: bring in Mellow, publish its nine documents together, show them, and
// change them without a redeployment. Google is a local stand-in and the operator is synthetic. See README.md.
import { nobody } from '../support/no-outside.mjs';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from '@playwright/test';
import { totp } from '../support/totp.mjs';
import { appUrl, gatewayUrl, real, startStack } from './stack.mjs';

let stack, browser, page;
const kinds = ['support', 'privacy', 'terms'], prefixes = ['', '/en', '/ja'];
const all = kinds.flatMap((kind) => prefixes.map((prefix) => `${prefix}/apps/mellow/${kind}`));
const read = async (path) => { const response = await fetch(appUrl + path, { redirect: 'manual' }); return { status: response.status, html: await response.text() }; };
const until = async (path, ok) => { let last; for (let n = 0; n < 40; n += 1) { last = await read(path); if (ok(last)) return last; await new Promise((done) => setTimeout(done, 250)); } assert.fail(`${path}: ${last.status}`); };

before(async () => {
  stack = await startStack({ seed: real ? 'update private.storefront_locales set published = true' : '', appEnv: { COCONENNE_SALES_MODE: 'external', COCONENNE_OFFER_CHECK: 'off', COCONENNE_PREVIEW_LOCALES: 'en,ja' } });
  browser = await chromium.launch({ proxy: nobody });
  const who = { sub: '90000000000009001', email: 'apps@example.test', name: 'Synthetic' }; stack.accounts.set(who.sub, who);
  const context = await browser.newContext({ baseURL: appUrl, viewport: { width: 1280, height: 900 } }); context.setDefaultTimeout(10_000);
  page = await context.newPage();
  const enter = async () => { await page.goto('/login?next=%2Fstudio'); await page.getByRole('button', { name: 'Google로 계속하기' }).click(); await page.locator(`[data-sub="${who.sub}"]`).click(); await page.waitForURL((url) => url.origin === appUrl && !url.pathname.startsWith('/auth/')); };
  await enter();
  await stack.db.query(`insert into public.admin_grants (user_id, granted_by, enroll_until) select id, 'stack test', now() + interval '30 minutes' from auth.users`);
  await enter();
  await page.getByLabel('인증 앱 이름').fill('stack test');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  const factor = (await page.getByTestId('totp-secret').innerText()).trim();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp(factor));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await page.waitForURL(`${appUrl}/studio`);
}, { timeout: 120_000 });
after(async () => { await browser?.close(); await stack?.stop(); });

test('APP-S01 bringing Mellow in makes nine drafts and the earlier privacy policy, and nothing is public', async () => {
  await page.goto('/studio/apps');
  await page.getByRole('button', { name: 'Mellow 초안 가져오기' }).click();
  await page.waitForURL('**/studio/apps/mellow?saved=imported');
  const { rows } = await stack.db.query(`select state, count(*)::int n from private.app_documents group by state order by state`);
  assert.deepEqual(rows, [{ state: 'draft', n: 9 }, { state: 'published', n: 3 }]);
  assert.equal(await page.locator('[data-outdated]').count(), 0);
  assert.equal(await page.locator('[data-app-slot] [class*=missingValue]').count(), 0);
});

test('APP-S02 nine documents go public together, and only once the app is shown', async () => {
  await page.goto('/studio/apps/mellow');
  assert.equal(await page.locator('[data-app-show] button').isDisabled(), true);
  const form = page.locator('[data-app-together]');
  for (const box of await form.locator('input[name=kind]').all()) await box.check();
  await form.locator('input[name=confirmed]').check();
  await form.getByRole('button').click();
  await page.waitForURL('**saved=together');
  const show = page.locator('[data-app-show]');
  await show.locator('input[name=confirmed]').check(); await show.getByRole('button').click();
  await page.waitForURL('**saved=shown');
  for (const path of all) { const { html } = await until(path, ({ status, html }) => status === 200 && html.includes('data-policy-status="published"')); assert.ok(!html.includes('{{'), path); }
  assert.match((await read('/apps/mellow/privacy?version=1')).html, /lunalism\.github\.io/);
  assert.match((await until('/apps/mellow', ({ html }) => html.includes('/apps/mellow/terms'))).html, /이용약관/);
});

test('APP-S03 a new version of the app appears on every page without a redeployment, and an old window cannot save over it', async () => {
  await page.goto('/studio/apps/mellow');
  const old = await page.context().newPage(); await old.goto('/studio/apps/mellow');
  const save = async (tab, version) => { await tab.locator('#info details > summary').first().click(); await tab.locator('#info input[name=version]').fill(version); await tab.getByRole('button', { name: '기본 정보 저장' }).click(); };
  await save(page, '1.0.1'); await page.waitForURL('**saved=info');
  for (const path of all.concat('/apps/mellow', '/ja/apps/mellow')) await until(path, ({ html }) => html.includes('1.0.1'));
  await save(old, '9.9'); await old.waitForURL('**error=CN_APP_STALE');
  await old.close();
  assert.match(await page.locator('[data-app-changes]').innerText(), /현재 버전: 1\.0 → 1\.0\.1/);
});

test('APP-S04 a draft is written, previewed and compared without leaking, then published, then the earlier text comes back as a new version', async () => {
  await page.goto('/studio/apps/mellow');
  await page.locator('[data-app-slot="support-ko"]').getByRole('button', { name: '새 버전 만들기' }).click();
  await page.waitForURL(/\/studio\/apps\/mellow\/[0-9a-f-]{36}$/);
  const address = page.url();
  const saved = () => page.locator('[data-save-state=saved]').waitFor();
  await page.getByText('제목 · 소개 · 핵심 요약').click();
  await page.getByLabel('제목', { exact: true }).fill('SECRET 새 지원 안내');
  await page.getByLabel('바뀐 내용').fill('시험 수정');
  await page.locator('input[type=date]').fill(new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10));
  assert.equal(await page.locator('select').filter({ hasText: '고르기' }).locator('option[value="app.version"]').count(), 1);
  assert.equal(await page.locator('select').filter({ hasText: '고르기' }).locator('option[value^="business"]').count(), 0);
  await page.locator('[data-dirty]').waitFor({ state: 'detached' }); await saved();
  for (const path of ['/apps/mellow/support', '/apps/mellow', '/apps/mellow/support?version=2', '/sitemap.xml']) assert.ok(!(await read(path)).html.includes('SECRET'), path);
  for (const path of [new URL(address).pathname, `${new URL(address).pathname}/preview`, '/studio/apps/mellow']) assert.ok(!(await read(path)).html.includes('SECRET'), path);
  const { rows: [{ keys }] } = { rows: [{ keys: stack.keys }] };
  for (const name of ['app_index', 'app_page']) { const answer = await fetch(`${gatewayUrl}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: keys.anon, authorization: `Bearer ${keys.anon}`, 'content-type': 'application/json' }, body: name === 'app_page' ? JSON.stringify({ p_app: 'mellow', p_kind: 'support', p_locale: 'ko', p_version: null }) : '{}' }); assert.equal(answer.status, 200); assert.ok(!(await answer.text()).includes('SECRET')); }
  await page.goto(`${address}/preview`); assert.match(await page.locator('h1').innerText(), /SECRET/);
  await page.goto('/studio/apps/mellow/compare/support?with=ja'); assert.match(await page.locator('main').innerText(), /한국어 · 초안 12개/);
  const { rows: [doc] } = await stack.db.query(`select id, revision from private.app_documents where state = 'draft' and kind = 'support'`);
  assert.ok(doc);
  await page.goto(address);
  await saved();
  await page.getByRole('button', { name: '공개하기…' }).click();
  const box = page.locator('[data-publish]');
  await box.getByRole('checkbox').check();
  await box.getByRole('button', { name: '지금 공개' }).click();
  await page.waitForURL(/saved=published/);
  await until('/apps/mellow/support', ({ html }) => html.includes('SECRET 새 지원 안내'));
  const { rows: [first] } = await stack.db.query(`select id from private.app_documents where kind = 'support' and locale = 'ko' and version = 1`);
  await page.goto(`/studio/apps/mellow/${first.id}`);
  await page.getByRole('button', { name: '이 글로 새 초안 만들기' }).click();
  await page.waitForURL((url) => /[0-9a-f-]{36}$/.test(url.pathname) && !url.pathname.endsWith(first.id));
  assert.equal(await page.getByLabel('제목', { exact: true }).inputValue(), 'Mellow 지원 및 문의');
});

test('APP-S05 hiding the app closes all nine addresses and the product page goes back to the earlier links', async () => {
  await page.goto('/studio/apps/mellow');
  const show = page.locator('[data-app-show]');
  await show.locator('input[name=confirmed]').check(); await show.getByRole('button').click();
  await page.waitForURL('**saved=hidden');
  for (const path of all) await until(path, ({ status }) => status === 404);
  await until('/apps/mellow', ({ html }) => html.includes('lunalism.github.io/Mellow/support') && !html.includes('/apps/mellow/terms'));
});
