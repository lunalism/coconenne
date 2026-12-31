// The creative studio (COCONENNE_SALES_MODE=external, the default) against real Auth, PostgREST and PostgreSQL 17: only the
// operator signs in, sign-ups are off in Auth, and what Studio saves is on the site without a redeployment. Google is a
// local stand-in and all data is synthetic. See README.md.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createHash } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { chromium } from '@playwright/test';
import { builtInListing, storedShape } from '../../lib/commerce/listings.ts';
import { totp } from '../support/totp.mjs';
import { appUrl, gatewayUrl, startStack, review } from './stack.mjs';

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
  assert.match(page.url(), /error=no_access/);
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

test('STUDIO-09 selling is paused for one language and for all, and an earlier setting comes back, on the site at once', async () => {
  const { page } = operator.device, visitor = await (await browser.newContext({ baseURL: appUrl })).newPage(), buy = visitor.locator('[data-offer-state] [data-offer=true]');
  const buttons = async (path) => { await visitor.goto(path); return buy.count(); }, book = '/books/bimoji-monthly-03';
  const change = async (names) => {
    await page.goto('/studio/links');
    for (const name of names) await page.locator(`[data-sale-control="${name}"] input`).click();
    await page.locator('[data-sale-form]').getByLabel('바뀔 내용을 확인했습니다').check();
    await page.locator('[data-sale-form]').getByRole('button', { name: '저장' }).click();
    await page.locator('[data-sale-controls]').getByRole('status').filter({ hasText: '저장했습니다' }).waitFor();
  };
  const locks = () => rows(`select name, enabled, changed_at from private.feature_switches order by name`), before = await locks();
  assert.equal(await buttons(book), 1);
  await change(['en']);
  assert.equal(await buttons(book), 1, 'the other language still sells');
  await change(['all']);
  assert.equal(await buttons(book), 0);
  assert.match(await visitor.locator('[data-offer-state="stopped"]').innerText(), /일시 판매 중단/);
  await page.locator('[data-sale-history] summary').click();
  await page.locator('[data-sale-row="1"]').getByLabel('이때의 설정을 다시 씁니다').check();
  await page.locator('[data-sale-row="1"]').getByRole('button', { name: '되돌리기' }).click();
  await page.locator('[data-sale-controls="3"]').waitFor();
  assert.equal(await buttons(book), 1);
  await change(['en']);
  assert.equal(await count('private.sale_controls'), 4, 'every change is kept');
  assert.deepEqual(await locks(), before, 'the locks of the own shop did not move');
  await visitor.context().close();
});

const nextCode = () => new Promise((resolve) => setTimeout(resolve, 30_000 - (Date.now() % 30_000) + 500)); // Auth accepts a code once
test('STUDIO-06 a spare authenticator is added from Studio: only after a fresh code, one at a time, and the first one stays', async () => {
  const { page } = operator.device, security = '/studio/settings/security', factors = () => rows(`select f.id, f.status, a.revoked_at from auth.mfa_factors f left join private.studio_factors a on a.factor_id = f.id order by f.created_at`);
  const [first] = await factors();
  const begin = async (code) => { await page.goto(security); await page.locator('[data-spare=closed] summary').click(); await page.getByLabel(/지금 쓰는 인증 앱.*6자리 코드/).fill(code); await page.getByRole('button', { name: '확인하고 추가 시작' }).click(); };
  await rows(`update public.admin_grants set enroll_until = now() - interval '1 minute'`); // the owner's first window is over
  await page.goto('/studio/mfa?add=1');
  assert.equal(new URL(page.url()).pathname, '/studio', 'no window: no enrolment page');
  await begin('000000');
  await page.waitForURL(/error=CN_MFA_CODE_WRONG/);
  assert.equal(await count('private.studio_spares'), 0);
  await nextCode();
  await begin(totp(factor));
  await page.waitForURL(/\/studio\/mfa\?add=1/);
  await page.getByLabel('인증 앱 이름').fill('left half way');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  await page.getByTestId('totp-secret').waitFor();
  await page.getByRole('link', { name: '등록하지 않고 보안 설정으로 돌아가기' }).click();
  await page.getByRole('button', { name: '추가 취소' }).click();
  await page.waitForURL(/spare=cancelled/);
  assert.deepEqual((await factors()).map(({ id }) => id), [first.id], 'the half-finished one is gone, the one in use is not');
  await nextCode();
  await begin(totp(factor));
  await page.waitForURL(/\/studio\/mfa\?add=1/);
  assert.match((await page.request.get('/studio/mfa?add=1')).headers()['cache-control'] ?? '', /no-store/);
  await page.getByLabel('인증 앱 이름').fill('spare phone');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  const secret = (await page.getByTestId('totp-secret').innerText()).trim();
  await page.getByLabel('인증 앱의 6자리 코드').fill('000000');
  await page.getByRole('button', { name: '등록 확인' }).click();
  await page.getByRole('alert').first().waitFor();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp(secret));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await page.waitForURL(/security\?spare=added/);
  assert.equal(await page.locator('[data-factor-count]').getAttribute('data-factor-count'), '2');
  assert.equal(await page.locator('[data-spare]').count(), 0, 'two are the most');
  const now = await factors();
  assert.deepEqual(now.map(({ id, status, revoked_at }) => [id === first.id, status, revoked_at]), [[true, 'verified', null], [false, 'verified', null]]);
  assert.deepEqual((await rows(`select stage from private.studio_spares order by created_at`)).map(({ stage }) => stage), ['cancelled', 'completed']);
  assert.equal(JSON.stringify(await rows('select * from public.audit_events')).includes(secret), false);
  await nextCode();
  for (const [name, key] of [['spare phone', secret], ['stack test', factor]]) {
    const { context, page: fresh } = await signIn(operator);
    await fresh.getByRole('radio', { name }).check();
    await enter(fresh, totp(key));
    await fresh.waitForURL(`${appUrl}/studio`);
    await context.close();
  }
}, { timeout: 200_000 });

test('STUDIO-07 the twelve policies are approved, published in one step for visitors, refused when one changes, and brought back', async () => {
  const { page } = operator.device, visitor = await (await browser.newContext({ baseURL: appUrl })).newPage(), release = '/studio/settings/policies/release';
  const paths = ['', '/en', '/ja'].flatMap((lang) => ['terms', 'privacy', 'refund', 'license'].map((slug) => `${lang}/${slug}`));
  // On this computer a text not yet published is shown and marked as a draft; the real site answers 404 (tests/policies.test.ts).
  const states = async () => { const out = []; for (const path of paths) { const html = await (await visitor.request.get(path)).text(); out.push(`${/data-policy-source="([^"]+)"/.exec(html)?.[1]} ${/data-policy-version="([^"]+)"/.exec(html)?.[1].slice(0, 1)} ${/data-policy-status="([^"]+)"/.exec(html)?.[1]}`); } return [...new Set(out)]; };
  const problem = async (name, text) => { await page.getByRole('button', { name }).click(); await page.getByRole('alert').filter({ hasText: text }).first().waitFor(); };
  await rows(`insert into private.seller_settings (business_name, representative, business_number, address, support_email, privacy_officer, privacy_email) values ('Synthetic', 'Synthetic Person', '000-00-00000', 'TEST ONLY', 'help@example.test', 'Synthetic Person', 'help@example.test')
    on conflict (id) do update set business_name = excluded.business_name, representative = excluded.representative, business_number = excluded.business_number, address = excluded.address, support_email = excluded.support_email, privacy_officer = excluded.privacy_officer, privacy_email = excluded.privacy_email`);
  await rows(`update private.storefront_locales set published = true`);
  await page.goto('/studio/settings/policies');
  await page.getByRole('button', { name: '초기 문서 가져오기' }).click();
  await page.waitForURL(/saved=imported/);
  await page.goto(release);
  assert.equal(await page.locator('[data-problems="0"]').count(), 12);
  const unpublished = await states();
  assert.equal(unpublished.every((line) => (review ? /^built-in . draft$/ : /^undefined undefined undefined$/).test(line)), true, unpublished.join());
  await page.getByRole('button', { name: /이 내용으로 승인합니다/ }).click();
  await page.waitForURL(/saved=approved/);
  await rows(`update private.policy_documents set content = jsonb_set(content, '{title}', '"Changed"') where slug = 'license' and locale = 'ja'`);
  await page.goto(release);
  await page.locator('[data-release-changed]').waitFor();
  assert.equal(await page.locator('[data-release-publish]').count(), 0);
  await page.getByRole('button', { name: /이 내용으로 승인합니다/ }).click();
  await page.waitForURL(/saved=approved/);
  const agree = async (form) => { for (const box of await form.getByRole('checkbox').all()) await box.check(); };
  const publish = page.locator('[data-release-publish]');
  await agree(publish);
  await rows(`update private.policy_documents set content = jsonb_set(content, '{title}', '"Changed again"') where slug = 'license' and locale = 'ja'`);
  await problem('정책 12종 함께 공개', '승인한 뒤 내용이 바뀐');
  assert.equal((await rows(`select count(*)::int n from private.policy_documents where version is not null`))[0].n, 0, 'none of the twelve');
  assert.deepEqual(await states(), unpublished);
  await page.goto(release);
  await page.getByRole('button', { name: /이 내용으로 승인합니다/ }).click();
  await page.waitForURL(/saved=approved/);
  await agree(publish);
  await page.getByRole('button', { name: '정책 12종 함께 공개' }).click();
  await page.waitForURL(/saved=published/);
  assert.deepEqual(await states(), ['database 1 published']);
  await visitor.goto('/refund');
  assert.match(await visitor.locator('article').innerText(), /help@example\.test/);
  assert.equal((await rows(`select count(distinct effective_on)::int n from private.policy_documents where version = 1`))[0].n, 1);
  // A second set, and then back to the words of the first: a third version, nothing taken away.
  const token = await tokenOf(page.context());
  for (const row of await rows(`select slug, locale, content from private.policy_documents where version = 1`)) {
    const content = { ...row.content, title: `Second ${row.slug} ${row.locale}` };
    const { data: id, status } = await rest(token, 'rpc/studio_policy_start', { p_slug: row.slug, p_locale: row.locale, p_from: null, p_content: content });
    assert.equal(status, 200);
    assert.ok([200, 204].includes((await rest(token, 'rpc/studio_policy_save', { p_id: id, p_revision: 1, p_content: content, p_change_note: 'Second', p_notice: 'none', p_effective_on: null, p_source: null })).status));
  }
  await page.goto(release);
  await page.getByRole('button', { name: /이 내용으로 승인합니다/ }).click();
  await page.waitForURL(/saved=approved/);
  await agree(publish);
  await page.getByRole('button', { name: '정책 12종 함께 공개' }).click();
  await page.waitForURL(/saved=published/);
  assert.deepEqual(await states(), ['database 2 published']);
  await page.locator('[data-release] summary').click();
  const back = page.locator('[data-release] form');
  await back.getByLabel(/되돌리는 이유/).fill('Rehearsal');
  await agree(back);
  await back.getByRole('button', { name: '이전 내용으로 되돌리기' }).click();
  await page.waitForURL(/saved=restored/);
  assert.deepEqual(await states(), ['database 3 published']);
  assert.equal((await rows(`select count(*)::int n from private.policy_documents a join private.policy_documents b using (slug, locale) where a.version = 1 and b.version = 3 and a.content = b.content`))[0].n, 12);
  await visitor.context().close();
}, { timeout: 120_000 });

test('STUDIO-08 特定商取引法に基づく表記: written, shown, linked, hidden and restored in Studio; the filing state stays with the operator', async () => {
  const { page } = operator.device, here = '/studio/settings/legal', visitor = await (await browser.newContext({ baseURL: appUrl })).newPage();
  const seen = async () => { const html = await (await visitor.request.get('/ja/legal')).text(); return /data-japan-legal="([^"]+)"/.exec(html)?.[1]; };
  const linked = async (path = '/ja/refund') => { await visitor.goto(path); return visitor.locator('[data-legal-link]').count(); };
  await page.goto(here);
  await page.locator('[data-legal="hidden"] [data-legal-phone]').waitFor();
  await page.getByRole('button', { name: '표시 방법 저장' }).click(); // both off: nothing changes and nothing is refused
  await page.waitForURL(/saved=display/);
  await page.goto(here);
  await page.getByLabel(/볼 수 있게 하기/).check();
  await page.getByLabel(/전화번호 없이|없이 공개하는/).check();
  await page.getByRole('button', { name: '표시 방법 저장' }).click();
  await page.getByRole('alert').filter({ hasText: '시행 중인 버전이 없습니다' }).first().waitFor();
  await page.goto(here);
  await page.getByRole('button', { name: '준비된 글로 초안 만들기' }).click();
  await page.waitForURL(/\/settings\/policies\/[0-9a-f-]{36}$/);
  assert.equal(await page.getByRole('link', { name: '한국어와 비교' }).count(), 0);
  const draft = page.url();
  await page.goto(`${draft}/preview`);
  const preview = await page.locator('[data-japan-legal="draft"]').innerText();
  assert.match(preview, /Synthetic Person/); assert.match(preview, /help@example\.test/); assert.match(preview, /（準備中）/);
  assert.doesNotMatch(preview, /販売事業者|販売業者/);
  const id = draft.split('/').pop(), token = await tokenOf(page.context()), today = (await rows(`select private.seoul_day(now())::text d`))[0].d;
  const go = async (document, note) => {
    const [row] = await rows(`select content, revision from private.policy_documents where id = $1`, [document]);
    assert.ok((await rest(token, 'rpc/studio_policy_save', { p_id: document, p_revision: row.revision, p_content: row.content, p_change_note: note, p_notice: 'none', p_effective_on: today, p_source: null })).status < 300);
    assert.equal((await rest(token, 'rpc/studio_policy_publish', { p_id: document, p_revision: row.revision + 1, p_publish_at: null, p_confirmed: true })).status, 200);
  };
  await go(id, '初版');
  assert.equal(await seen(), review ? 'draft' : undefined, 'published, not shown: only this computer’s review copy shows the draft');
  const show = async (visible, footer) => {
    await page.goto(here);
    await page.getByLabel(/볼 수 있게 하기/).setChecked(visible); await page.getByLabel(/하단에 링크/).setChecked(footer); await page.getByLabel(/없이 공개하는/).setChecked(true);
    await page.getByRole('button', { name: '표시 방법 저장' }).click(); await page.waitForURL(/saved=display/);
  };
  await show(true, false);
  assert.equal(await seen(), 'published'); assert.equal(await linked(), 0);
  await show(true, true);
  assert.equal(await linked(), 1); assert.equal(await linked('/refund'), 0, 'Japanese pages only');
  assert.equal((await visitor.request.get('/legal')).status(), 404); assert.equal((await visitor.request.get('/en/legal')).status(), 404);
  // A second version, then back to the first: a third version with the first one's words.
  await page.goto(here);
  await page.getByRole('button', { name: '새 버전 만들기' }).click();
  await page.waitForURL(/\/settings\/policies\/[0-9a-f-]{36}$/);
  const second = page.url().split('/').pop();
  await rows(`update private.policy_documents set content = jsonb_set(content, '{description}', '"TEST second"') where id = $1`, [second]);
  await go(second, '第2版');
  await page.goto(here); // refreshes nothing by itself: the site is told through the display form
  await show(true, true);
  assert.match(await (await visitor.request.get('/ja/legal')).text(), /TEST second/);
  await page.goto(`/studio/settings/policies/${id}`);
  await page.getByRole('button', { name: /새 (초안|버전)|초안/ }).first().click();
  await page.waitForURL((url) => /\/settings\/policies\/[0-9a-f-]{36}$/.test(url.pathname) && !url.pathname.endsWith(id));
  await go(page.url().split('/').pop(), '初版に戻す');
  await show(true, true);
  assert.doesNotMatch(await (await visitor.request.get('/ja/legal')).text(), /TEST second/);
  await show(false, false);
  assert.equal(await seen(), review ? 'draft' : undefined); assert.equal(await linked(), 0);
  // The filing state.
  await page.goto('/studio/settings/seller');
  await page.locator('[data-seller-elsewhere]').getByText('Gumroad').waitFor();
  await page.locator('[data-filing] select').selectOption('processing');
  await page.getByRole('button', { name: '상태 저장' }).click();
  await page.waitForURL(/saved=filing/);
  assert.equal(await page.locator('[data-filing]').getAttribute('data-filing'), 'processing');
  for (const path of ['/', '/en', '/ja', '/terms']) assert.doesNotMatch(await (await visitor.request.get(path)).text(), /변경신고|처리 중/, path);
  await page.goto('/studio/settings/readiness');
  const reasons = await page.locator('section[aria-label="정책과 법정표시를 공개하지 못하는 이유"]').innerText();
  assert.match(reasons, /일본 특정상거래법 표시/); assert.match(reasons, /고객지원 전화|전화/);
  await visitor.context().close();
}, { timeout: 120_000 });

test('STUDIO-11 the telephone assistant is kept apart from the main number, shown and hidden at once, and put back', async () => {
  const { page } = operator.device, visitor = await (await browser.newContext({ baseURL: appUrl })).newPage(), number = '070-0000-0002';
  const seen = async (path = '/') => (await (await visitor.request.get(path)).text()).replace(/\D/g, '').includes(number.replace(/\D/g, ''));
  const save = async (visible) => {
    await page.goto('/studio/settings/seller'); const form = page.locator('[data-ai-form]');
    await form.locator('[name=phone]').fill(number); await form.locator('[name=visible]').setChecked(visible);
    if (visible) await form.locator('[name=ready]').check();
    await form.locator('[name=confirmed]').check(); await form.getByRole('button', { name: 'AI 상담 저장' }).click();
    await page.waitForURL(/saved=ai/); // the action has finished: stored pages are out of date from here on
  };
  await save(false); assert.equal(await seen(), false, 'a hidden number is on no page');
  await save(true); for (const path of ['/', '/en', '/ja', '/about']) assert.equal(await seen(path), true, path);
  await page.goto('/studio/settings/seller'); await page.locator('[data-ai-history] summary').click();
  await page.locator('[data-ai-row="1"] [name=confirmed]').check(); await page.locator('[data-ai-row="1"]').getByRole('button').click();
  await page.locator('[data-ai-support=off]').waitFor(); assert.equal(await seen(), false, 'put back: hidden again');
  assert.equal(await count('private.ai_support'), 3, 'every change is kept'); await visitor.context().close();
});

test('STUDIO-10 as on the day of the move: twelve policies, the Japanese disclosure and every buy button open together; members, orders and Studio stay shut', async () => {
  const { page } = operator.device, visitor = await (await browser.newContext({ baseURL: appUrl })).newPage(), html = async (path) => (await visitor.request.get(path)).text();
  await page.goto('/studio/settings/legal');
  await page.getByLabel(/볼 수 있게 하기/).check(); await page.getByLabel(/하단에 링크/).check(); await page.getByLabel(/없이 공개하는/).check();
  await page.getByRole('button', { name: '표시 방법 저장' }).click(); await page.waitForURL(/saved=display/);
  const buttons = async (lang) => { await visitor.goto(`${lang}/books/bimoji-monthly-03`); return visitor.locator('[data-offer-state] [data-offer=true]').count(); };
  for (const lang of ['', '/en', '/ja']) {
    for (const slug of ['terms', 'privacy', 'refund', 'license']) assert.match(await html(`${lang}/${slug}`), /data-policy-status="published"/, `${lang}/${slug}`);
    assert.equal(await buttons(lang), 1, lang);
    assert.equal(await visitor.locator('a[href*="/login"], a[href*="/library"], a[href*="/studio"], a[href*="/orders"], a[href*="/checkout"]').count(), 0, lang);
    assert.equal(await visitor.locator('[data-legal-link]').count(), lang === '/ja' ? 1 : 0, lang);
  }
  assert.match(await html('/ja/legal'), /data-japan-legal="published"/);
  for (const path of ['/library', '/account', '/orders/00000000-0000-4000-8000-000000000001']) assert.equal((await visitor.request.get(path)).status(), 404, path);
  // Japanese alone can be paused and resumed; the disclosure and the policies stay.
  for (const [left, state] of [[0, 'stopped'], [1, 'on_sale']]) {
    await page.goto('/studio/links');
    await page.locator('[data-sale-control="ja"] input').click();
    await page.locator('[data-sale-form]').getByLabel('바뀔 내용을 확인했습니다').check();
    await page.locator('[data-sale-form]').getByRole('button', { name: '저장' }).click();
    await page.locator('[data-sale-controls]').getByRole('status').filter({ hasText: '저장했습니다' }).waitFor();
    assert.deepEqual([await buttons('/ja'), await visitor.locator('[data-offer-state]').getAttribute('data-offer-state')], [left, state]);
    assert.deepEqual([await buttons(''), await buttons('/en')], [1, 1]);
    assert.match(await html('/ja/legal'), /data-japan-legal="published"/);
  }
  await visitor.context().close();
}, { timeout: 120_000 });

test('STUDIO-12 the telephone assistant reads prices, sale states and the policies in force through its own key; many calls at once stay counted and limited', async () => {
  const { page, context } = operator.device, token = await tokenOf(context);
  await page.goto('/studio/settings/assistant');
  await page.waitForLoadState('networkidle');
  await page.locator('[data-mcp-key-form] input').fill('통합 시험'); await page.locator('[data-mcp-key-form] select').selectOption('90'); await page.locator('[data-mcp-key-form] button').click(); await page.locator('[data-mcp-new-key]').waitFor();
  await page.getByRole('button', { name: '보기', exact: true }).click(); const key = (await page.locator('[data-mcp-key]').innerText()).trim();
  await page.reload(); await page.waitForLoadState('networkidle');
  for (const toggle of await page.locator('[data-mcp-form] [role=switch]').all()) await toggle.click();
  await page.locator('[data-mcp-form] [name=confirmed]').check(); await page.locator('[data-mcp-form]').getByRole('button', { name: '조회 설정 저장' }).click(); await page.waitForURL(/saved=settings/);

  const client = new Client({ name: 'stack', version: '1' }); await client.connect(new StreamableHTTPClientTransport(new URL(`${appUrl}/api/mcp/coco`), { requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
  const ask = async (name, args) => (await client.callTool({ name, arguments: args })).structuredContent, march = { siteLanguage: 'ko', productId: 'bimoji-ko', option: '03' };
  assert.equal((await ask('get_product_price', march)).priceMinor, 399);
  const values = builtInListing('bimoji-ko'), data = storedShape({ ...values, options: values.options.map((item) => item.key === '03' ? { ...item, priceMinor: 449 } : item) });
  const revision = (await rows(`select revision from private.external_listings where id = 'bimoji-ko'`))[0]?.revision ?? 0;
  assert.equal((await rest(token, 'rpc/studio_external_listing_save', { p_id: 'bimoji-ko', p_revision: revision, p_data: data })).status, 200);
  await rows(`update private.external_listings set link_state = 'ok' where id = 'bimoji-ko'`);
  assert.equal((await ask('get_product_price', march)).displayPrice, '$4.49');
  for (const [language, list] of [['ko', ['terms', 'privacy', 'refund', 'license']], ['en', ['terms', 'privacy', 'refund', 'license']], ['ja', ['terms', 'privacy', 'refund', 'license', 'japan_disclosure']]]) for (const policy of list) {
    const out = await ask('get_policy', { policy, language }); assert.equal(out.status, 'ok', `${language} ${policy}`); assert.equal(out.inForce, true); assert.ok(out.clauses.length > 3);
  }
  // Two keys at most, also when three are added in the same moment.
  const added = await Promise.all(['a', 'b', 'c'].map((name) => rest(token, 'rpc/studio_mcp_key_add', { p_hash: name.repeat(64), p_label: name })));
  assert.equal(added.filter(({ status }) => status === 200).length, 1); assert.equal(await count(`private.mcp_keys where revoked_at is null`), 2);
  // 150 at the same moment: never more than 120 a minute, and every accepted one is counted.
  const before = (await rows(`select coalesce(sum(n), 0)::int as n from private.mcp_days`))[0].n, hash = createHash('sha256').update(key).digest('hex');
  // macOS keeps at most 128 connections waiting (kern.ipc.somaxconn). One that was refused there never reached the database: it dials again.
  const dial = (...to) => fetch(...to).catch((problem) => { if (problem.cause?.code === 'ECONNRESET' && problem.cause.syscall === 'connect') return dial(...to); throw problem; });
  const states = (await Promise.all(Array.from({ length: 150 }, () => dial(`${gatewayUrl}/rest/v1/rpc/mcp_open`, { method: 'POST', headers: { apikey: stack.keys.anon, authorization: `Bearer ${stack.keys.anon}`, 'content-type': 'application/json' }, body: JSON.stringify({ p_key: hash, p_tool: 'connect' }) }).then((response) => response.json())))).map(({ state }) => state);
  const accepted = states.filter((state) => state === 'ok').length; assert.equal(states.length, 150); assert.ok(accepted <= 120 && states.every((state) => ['ok', 'limited'].includes(state)), JSON.stringify(states.slice(0, 5)));
  assert.equal((await rows(`select sum(n)::int as n from private.mcp_days`))[0].n - before, accepted); assert.equal(await count('private.mcp_minutes') <= 60, true);
  for (const body of [{ p_key: 'x', p_tool: 'connect' }, { p_key: 'f'.repeat(64), p_tool: 'connect' }]) assert.deepEqual(await (await fetch(`${gatewayUrl}/rest/v1/rpc/mcp_open`, { method: 'POST', headers: { apikey: stack.keys.anon, authorization: `Bearer ${stack.keys.anon}`, 'content-type': 'application/json' }, body: JSON.stringify(body) })).json(), { state: 'denied' });
  await client.close();
}, { timeout: 90_000 });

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
