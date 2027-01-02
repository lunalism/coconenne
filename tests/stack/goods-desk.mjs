// An operator signed in to Studio with the product screens, and a visitor beside it; shared by goods.stack.mjs and originals.stack.mjs.
import { nobody } from '../support/no-outside.mjs';
import { chromium, webkit } from '@playwright/test';
import { totp } from '../support/totp.mjs';
import { appUrl, real, startStack } from './stack.mjs';

/** `seed`: more SQL before the app starts, so that nothing it keeps is older. */
export async function openDesk({ seed = '', appEnv = {} } = {}) {
  let stack, browser, page, visitor;
  const rows = async (sql, params) => (await stack.db.query(sql, params)).rows;
  async function newSeries({ key, name, learning, explanation, own }) {
    await page.goto('/studio/goods');
    const form = page.locator('[data-goods-new]');
    await form.getByLabel('한국어 이름').fill(name); await form.getByLabel(/^주소 이름/).fill(key);
    await form.getByLabel('배우는 언어').selectOption(learning); await form.getByLabel('설명 언어').selectOption(explanation);
    if (own) await form.getByLabel(/^(영어|일본어) 이름/).fill(own);
    await form.getByRole('button', { name: '초안 만들기' }).click();
    await page.waitForURL(`**/studio/goods/collection/${key}`);
  }
  async function openImport({ series, diary, language, price }) {
    await page.goto('/studio/goods/import');
    if (diary) await page.getByLabel('등록할 곳').selectOption('diary'); else await page.getByLabel('시리즈', { exact: true }).selectOption(series);
    if (language) await page.getByLabel('PDF 언어').selectOption(language);
    await page.getByLabel('기본 가격 (달러)').fill(price);
    for (const label of [/최종 PDF입니다/, /이용 조건\(라이선스\)/, /구매 주소를 모두 열어/]) await page.getByLabel(label).check();
  }
  const put = (files) => page.locator('[data-goods-import] [data-drop] input').setInputFiles(files);
  const states = async (state, count) => { await page.waitForFunction(([s, n]) => document.querySelectorAll(`[data-import-row][data-state="${s}"]`).length === n, [state, count], { timeout: 90_000 }); };
  const csvOf = (list) => ({ name: 'list.csv', mimeType: 'text/csv', buffer: Buffer.from(`\ufefffile,volume,title,summary,price,url,pages\r\n${list.map((line) => line.map((cell) => (/[",]/.test(String(cell)) ? `"${cell}"` : cell)).join(',')).join('\r\n')}\r\n`) });
  /** What was registered just now is chosen already, and nothing else is. */
  async function publishNew(expected) {
    await page.goto('/studio/goods');
    await page.locator(`[data-publish-ask="${expected}"]`).click();
    await page.locator(`[data-publish-go="${expected}"]`).click();
    await page.locator(`[data-published="${expected}"]`).filter({ hasText: '공개했습니다' }).waitFor();
  }

  stack = await startStack({ // A real site is opened to search by the setting in its database, as the owner would; a computer simulates it. A test deployment stays shut whatever is saved.
    seed: `update private.storefront_locales set published = true; insert into private.search_settings (data) values ('{"indexing":true,"ai_search":true,"ai_training":false,"google_extended":false,"faq":true,"verify_google":null,"verify_naver":null,"verify_bing":null}'); ${seed}`, appEnv: { COCONENNE_SALES_MODE: 'external', COCONENNE_OFFER_CHECK: 'off', COCONENNE_PAGE_CACHE: 'on', COCONENNE_SEO_SIMULATE_INDEXING: '1', ...appEnv } });
  browser = await (process.env.STACK_BROWSER === 'webkit' ? webkit : chromium).launch({ proxy: nobody }); // STACK_BROWSER=webkit: as Safari
  // One diary in two colours, as product rows that exist (their pages and records are in the code).
  for (const [n, colour] of [[43, 'oatmeal'], [42, 'sage']]) {
    const [{ id }] = await rows(`insert into public.products (slug, title, price_krw, description, cover_path, category_id, status, duration_months, dated, year_from, month_from, year_to, month_to, colour, series) select $1, 'Synthetic diary', 1000, 'TEST ONLY', $2, id, 'draft', 60, true, 2027, 1, 2031, 12, $3, 'coconenne-diary' from public.product_categories where kind = 'diary' limit 1 returning id`, [`diary-0000${n}`, `/covers/diary-0000${n}.jpg`, colour]);
    const [asset] = await rows(`insert into public.asset_versions (product_id, object_path, byte_length, sha256, label) values ($1, $2, 10, $3, 'v1') returning id`, [id, `test/${n}.pdf`, String(n).repeat(32)]);
    await rows(`insert into public.asset_verifications (asset_version_id, ok) values ($1, true)`, [asset.id]);
    await rows(`update public.products set current_asset_version_id = $1, status = 'published' where id = $2`, [asset.id, id]);
  }
  const who = { sub: '90000000000000001', email: 'studio.1@example.test', name: 'Synthetic 1' };
  stack.accounts.set(who.sub, who);
  const signIn = async () => { const context = await browser.newContext({ baseURL: appUrl, viewport: { width: 1280, height: 900 } }); context.setDefaultTimeout(15_000); const tab = await context.newPage(); await tab.goto('/login?next=%2Fstudio'); await tab.getByRole('button', { name: 'Google로 계속하기' }).click(); await tab.locator(`[data-sub="${who.sub}"]`).click(); await tab.waitForURL((url) => url.origin === appUrl && !url.pathname.startsWith('/auth/')); return tab; };
  await (await signIn()).context().close();
  await rows(`insert into public.admin_grants (user_id, granted_by, enroll_until) select id, 'stack test', now() + interval '30 minutes' from auth.users`);
  page = await signIn();
  await page.goto('/studio');
  await page.getByLabel('인증 앱 이름').fill('stack test');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp((await page.getByTestId('totp-secret').innerText()).trim()));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await page.waitForURL(`${appUrl}/studio`);
  visitor = await (await browser.newContext({ baseURL: appUrl })).newPage();
  // A screen that is still moving on after the step before can cut off the next address in WebKit: let it arrive, then ask once more.
  const go = page.goto.bind(page); page.goto = async (...to) => { try { return await go(...to); } catch (error) { if (!/interrupted by another navigation/.test(String(error))) throw error; await page.waitForLoadState('load'); return go(...to); } };
  return { stack, browser, page, visitor, rows, newSeries, openImport, put, states, csvOf, publishNew, close: async () => { await browser.close(); await stack.stop(); console.log(`Logs and data directory: ${stack.work}`); } };
}
