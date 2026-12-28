// The creative studio (COCONENNE_SALES_MODE=external, the default) against real Auth, PostgREST and PostgreSQL 17: only the
// operator signs in, sign-ups are off in Auth, and what Studio saves is on the site without a redeployment. Google is a
// local stand-in and all data is synthetic. See README.md.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from '@playwright/test';
import { totp } from '../support/totp.mjs';
import { appUrl, gatewayUrl, startStack } from './stack.mjs';

let stack, browser, operator, factor;
const rows = async (sql, params) => (await stack.db.query(sql, params)).rows;
const count = async (table) => (await rows(`select count(*)::int as n from ${table}`))[0].n;
const person = (serial) => { const made = { sub: `9000000000000${String(serial).padStart(4, '0')}`, email: `studio.${serial}@example.test`, name: `Synthetic ${serial}` }; stack.accounts.set(made.sub, made); return made; };
async function signIn(who, next = '/studio') {
  const context = await browser.newContext({ baseURL: appUrl, viewport: { width: 1280, height: 900 } });
  context.setDefaultTimeout(8_000);
  const page = await context.newPage();
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await page.locator(`[data-sub="${who.sub}"]`).click();
  await page.waitForURL((url) => url.origin === appUrl && !url.pathname.startsWith('/auth/'));
  return { context, page };
}
const tokenOf = async (context) => {
  const parts = (await context.cookies(appUrl)).filter(({ name }) => /^sb-.*-auth-token(\.\d+)?$/.test(name)).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  const value = decodeURIComponent(parts.map((part) => part.value).join(''));
  return value && JSON.parse(value.startsWith('base64-') ? Buffer.from(value.slice(7), 'base64url').toString() : value).access_token;
};
const rest = async (token, path, body) => { const response = await fetch(`${gatewayUrl}/rest/v1/${path}`, { method: body ? 'POST' : 'GET', headers: { apikey: stack.keys.anon, authorization: `Bearer ${token ?? stack.keys.anon}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: response.status, data: await response.json().catch(() => null) }; };
const enter = async (page, code) => { await page.getByLabel(/6자리 코드/).first().fill(code); await page.getByRole('button', { name: /^(확인|인증|코드 확인)/ }).first().click(); };

before(async () => {
  stack = await startStack({ appEnv: { COCONENNE_SALES_MODE: 'external', COCONENNE_OFFER_CHECK: 'off' } });
  browser = await chromium.launch();
  await rows(`insert into public.products (slug, title, price_krw, description, cover_path, category_id, status) select 'bimoji-monthly-01', 'Synthetic', 1000, 'TEST ONLY', '/covers/bimoji-monthly-01.jpg', id, 'draft' from public.product_categories where code = 'handwriting'`);
  const { id } = (await rows(`select id from public.products`))[0];
  const asset = (await rows(`insert into public.asset_versions (product_id, object_path, byte_length, sha256, label) values ($1, 'test/x.pdf', 10, $2, 'v1') returning id`, [id, 'a'.repeat(64)]))[0];
  await rows(`insert into public.asset_verifications (asset_version_id, ok) values ($1, true)`, [asset.id]);
  await rows(`update public.products set current_asset_version_id = $1, status = 'published' where id = $2`, [asset.id, id]);
}, { timeout: 120_000 });
after(async () => { await browser?.close(); await stack?.stop(); if (stack) console.log(`Logs and data directory: ${stack.work}`); });

test('STUDIO-01 while Auth still accepts sign-ups, an unknown account is turned away and signed out, but Auth has kept a record of it', async () => {
  operator = person(1);
  const { context, page } = await signIn(operator);
  assert.match(page.url(), /error=members_closed/);
  assert.equal(await tokenOf(context), '');
  assert.equal(await count('auth.users'), 1);
  await context.close();
});

test('STUDIO-02 the operator registers the second factor; before that no Studio page opens', async () => {
  await rows(`insert into public.admin_grants (user_id, granted_by, enroll_until) select id, 'stack test', now() + interval '30 minutes' from auth.users`);
  const { context, page } = await signIn(operator);
  await page.waitForURL(`${appUrl}/studio/mfa**`);
  for (const path of ['/studio/products', '/studio/links', '/studio/settings/policies']) { await page.goto(path); assert.match(page.url(), /\/studio\/mfa/, path); }
  assert.notEqual((await rest(await tokenOf(context), 'rpc/studio_external_offers', {})).status, 200);
  await page.goto('/studio');
  await page.getByLabel('인증 앱 이름').fill('stack test');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  factor = (await page.getByTestId('totp-secret').innerText()).trim();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp(factor));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await page.waitForURL(`${appUrl}/studio`);
  await context.close();
});

test('STUDIO-03 with sign-ups off in Auth the operator still signs in with Google and the second factor; a new account leaves no record at all', async () => {
  await stack.stopAuth();
  stack.authEnv.GOTRUE_DISABLE_SIGNUP = 'true';
  await stack.startAuth();
  const before = [await count('auth.users'), await count('auth.identities')];
  const { context: none, page: refused } = await signIn(person(2));
  assert.match(refused.url(), /\/login\?error=members_closed&next=%2Fstudio/);
  await refused.getByText('운영자로 등록된 Google 계정이 아니어서').waitFor();
  assert.deepEqual([await count('auth.users'), await count('auth.identities')], before);
  assert.equal(await tokenOf(none), '');
  await none.close();
  const { context, page } = await signIn(operator);
  await page.waitForURL(`${appUrl}/studio/mfa**`);
  await enter(page, '000000');
  await page.getByRole('alert').first().waitFor();
  await page.goto('/studio/links');
  assert.match(page.url(), /\/studio\/mfa/);
  await new Promise((resolve) => setTimeout(resolve, 30_000 - (Date.now() % 30_000) + 500)); // a code works once
  await enter(page, totp(factor));
  await page.waitForURL((url) => url.pathname.startsWith('/studio') && url.pathname !== '/studio/mfa');
  operator.device = { context, page };
});

test('STUDIO-04 a sales link and the host name saved in Studio are on the site at once', async () => {
  const { page } = operator.device, visitor = await (await browser.newContext({ baseURL: appUrl })).newPage(), url = 'https://example-shop.gumroad.com/l/sample';
  const buy = visitor.locator('[data-offer-state] [data-offer=true]');
  await visitor.goto('/books/bimoji-monthly-01');
  assert.match(await buy.getAttribute('href'), /chrisholic\.gumroad\.com\/l\/bimoji-japanese-handwriting\?variant=1/, 'no link in Studio: the owner’s listing');
  await page.goto('/studio/links?edit=bimoji-monthly-01');
  await page.locator('[data-offer-form]').getByLabel('판매 주소').fill(url);
  await page.locator('[data-offer-form]').getByRole('button', { name: '저장' }).click();
  await page.getByRole('button', { name: '직접 열어 확인했습니다' }).click();
  await page.getByRole('status').filter({ hasText: '주소가 열리는 것을 확인했습니다' }).waitFor();
  await visitor.reload();
  assert.equal(await buy.getAttribute('href'), url);
  // The product page twelve months share (migration 26, the real functions): one save moves the other months, never the one with its own link.
  await page.goto('/studio/links?listing=bimoji-ko');
  const form = page.locator('[data-listing-form="bimoji-ko"]');
  await form.getByLabel('상품 페이지 주소').fill('https://example-shop.gumroad.com/l/moved');
  await form.getByRole('button', { name: '저장하고 상품 페이지 확인' }).click();
  await page.locator('[data-listing-saved]').waitFor();
  await page.getByLabel('모든 옵션 이름까지 봤습니다').check();
  await page.getByRole('button', { name: '직접 확인했습니다' }).click();
  await page.locator('[data-listing-saved="listing_ok"]').waitFor();
  await visitor.goto('/books/bimoji-monthly-02');
  assert.match(await buy.getAttribute('href'), /example-shop\.gumroad\.com\/l\/moved\?variant=2/);
  await visitor.goto('/books/bimoji-monthly-01');
  assert.equal(await buy.getAttribute('href'), url);
  assert.equal(await count('private.external_listings'), 1);
  await page.goto('/studio/settings/policies');
  assert.match(await page.locator('main').innerText(), /일본어/);
  await page.goto('/studio/settings/site');
  await page.getByLabel('호스팅 회사 이름').fill('Example Hosting');
  await page.locator('section').filter({ hasText: '호스팅 서비스 제공자' }).getByRole('button', { name: '저장' }).click();
  await page.waitForURL(/saved=/);
  await visitor.reload();
  assert.match(await visitor.locator('footer').innerText(), /Example Hosting/);
  await visitor.context().close();
});

test('STUDIO-05 what members had is closed for direct calls too, and signing out ends the operator’s access', async () => {
  const { context, page } = operator.device, token = await tokenOf(context);
  await rows(`update private.feature_switches set enabled = false, changed_at = now() where name in ('own_orders', 'new_members')`);
  for (const path of ['/library', '/account', '/login', '/studio/orders', '/studio/refunds', '/studio/settings/privacy']) assert.equal((await context.request.get(path, { maxRedirects: 0 })).status(), 404, path);
  assert.equal((await context.request.post('/api/downloads', { data: { action: 'issue', id: '00000000-0000-4000-8000-000000000001' }, headers: { origin: appUrl } })).ok(), false);
  await assert.rejects(rows(`insert into public.orders (user_id, product_id, asset_version_id, title_snapshot, price_krw) select u.id, p.id, p.current_asset_version_id, 'x', 1000 from auth.users u, public.products p`), /CN_ORDERS_CLOSED/);
  assert.equal(await count('public.orders'), 0);
  assert.equal((await rest(token, 'rpc/studio_external_offers', {})).status, 200);
  assert.equal((await rest(null, 'rpc/studio_external_offers', {})).status >= 400, true);
  await page.goto('/studio');
  assert.match((await page.request.get('/studio')).headers()['cache-control'] ?? '', /no-store/);
  await page.locator('aside').getByRole('button', { name: '로그아웃' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/studio'));
  await page.goto('/studio');
  assert.match(page.url(), /\/login\?next=%2Fstudio/);
  assert.notEqual((await rest(token, 'rpc/studio_external_offers', {})).status, 200, 'the old token is refused');
  await context.close();
});
