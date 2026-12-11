import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

/** Every cover <img> on the page decoded (served through next/image) and keeps the A4 ratio. */
async function expectCoversLoaded(page: import('@playwright/test').Page) {
  const covers = page.locator('img[src*="covers"]');
  expect(await covers.count()).toBeGreaterThan(0);
  for (const cover of await covers.all()) {
    await cover.scrollIntoViewIfNeeded();
    await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    const ratio = await cover.evaluate((img: HTMLImageElement) => img.getBoundingClientRect().height / img.getBoundingClientRect().width);
    expect(Math.abs(ratio - 1273 / 900)).toBeLessThan(0.02); // uncropped, undistorted
  }
}

test('T01: storefront, real catalog, free workbook and FUMIUNE work on desktop and 360px', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('쓰는 즐거움');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await expectCoversLoaded(page);
    await page.screenshot({ path: info.outputPath(`storefront-${width}.png`), fullPage: true });
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: '본문 바로가기' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();
    await expect(page.locator('#books')).toContainText('판매 준비 중');
    await expect(page.locator('#books')).not.toContainText('₩');
    await page.getByRole('link', { name: /^\d{1,2}월호 살펴보기$/ }).click();
    await expect(page).toHaveURL(/\/books\/bimoji-monthly-\d{2}$/);
    await page.goto('/');
    await page.getByRole('link', { name: '무료 워크북 살펴보기', exact: true }).click();
    await expect(page).toHaveURL(/\/samples$/);
    await page.goto('/');
    await page.locator('#books').getByRole('link', { name: '12권 모두 보기', exact: true }).click();
    await expect(page).toHaveURL(/\/books$/);
    await expect(page.locator('main').getByRole('link', { name: /월호/ })).toHaveCount(12);
    await expectCoversLoaded(page);
    await page.screenshot({ path: info.outputPath(`books-${width}.png`), fullPage: true });
    await page.getByRole('link', { name: /^1월호/ }).click();
    await expect(page.getByRole('heading', { name: '365日の美文字習慣 — 1월호', level: 1 })).toBeVisible();
    await expect(page.getByText('A4 PDF · 95쪽 (연습 93쪽)')).toBeVisible();
    await expect(page.getByRole('heading', { name: '판매 준비 중' })).toBeVisible();
    await expect(page.getByRole('button', { name: /주문/ })).toHaveCount(0);
    await expectCoversLoaded(page);
    await page.screenshot({ path: info.outputPath(`issue-${width}.png`), fullPage: true });
    await page.getByRole('link', { name: '무료 체험', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: '大人の美文字練習帳', level: 1 })).toBeVisible();
    await expect(page.getByText('A4 PDF · 83쪽 · 20.1 MB')).toBeVisible();
    await expect(page.getByRole('heading', { name: '배포 준비 중' })).toBeVisible();
    await expect(page.getByRole('link', { name: /PDF 받기/ })).toHaveCount(0);
    await expectCoversLoaded(page);
    await page.screenshot({ path: info.outputPath(`free-workbook-${width}.png`), fullPage: true });
    await page.getByRole('link', { name: 'FUMIUNE', exact: true }).click();
    await expect(page.getByRole('heading', { name: '개발 현황' })).toBeVisible();
  }
  expect((await page.goto('/books/spring'))?.status()).toBe(404);
  expect((await page.goto('/api/sample'))?.status()).toBe(404);
  // The synthetic seasonal catalog exists only under /demo.
  await page.goto('/demo/books/autumn');
  await expect(page.getByRole('button', { name: '데모 주문하기' })).toBeVisible();
  await expect(page.getByText('가상 가격')).toBeVisible();
  expect(errors).toEqual([]);
});

test('T02/T04/T06/T12/T21: simulated payment, receipt, library and remedy', async ({ page, browser, baseURL }) => {
  await page.goto('/demo/library');
  await expect(page).toHaveURL(/\/demo\/login$/);
  await page.getByRole('button', { name: '체험 회원으로 입장', exact: true }).click();
  await expect(page.getByText('여름을 쓰는 시간')).toBeVisible();
  await expect(page.getByText('가을을 쓰는 시간')).toHaveCount(0);
  expect((await page.goto('/demo/admin'))?.status()).toBe(403);
  expect((await page.goto('/demo/orders/DEMO-103'))?.status()).toBe(404);

  const admin = await browser.newPage({ baseURL });
  await admin.goto('/demo/login');
  await admin.getByLabel('운영자 키').fill('invalid');
  await admin.getByRole('button', { name: '체험 운영자로 입장' }).click();
  await expect(admin.locator('main').getByRole('alert')).toContainText('운영자 키');
  const key = readFileSync(join(process.env.COCONENNE_TEST_DEMO_DIR!, 'operator-key'), 'utf8');
  await admin.getByLabel('운영자 키').fill(key.trim());
  await admin.getByRole('button', { name: '체험 운영자로 입장' }).click();
  await admin.getByRole('link', { name: '주문·입금' }).click();
  const order = admin.locator('article').filter({ hasText: 'DEMO-102' });
  await order.getByRole('checkbox').check();
  await order.getByRole('button', { name: '가상 입금 확인' }).click();
  await expect(order).toContainText('알림 모의 대기열');

  await page.goto('/demo/orders/DEMO-102');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: '교재 파일 받기' }).click();
  await expect(page.getByRole('status')).toContainText('전체 파일을 수신했습니다');
  const pdf = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PDF 저장' }).click();
  expect((await pdf).suggestedFilename()).toBe('coconenne-demo-workbook.pdf');
  await page.getByRole('link', { name: '다운로드 내역' }).click();
  await expect(page.getByText('전체 파일 수신 확인 1회')).toBeVisible();
  await page.getByRole('link', { name: '주문으로 돌아가기' }).click();
  await expect(page.getByRole('option', { name: '단순 변심' })).toHaveCount(0);
  await page.getByRole('button', { name: '데모 요청 접수' }).click();
  await expect(page.getByRole('heading', { name: '환불 검토' })).toBeVisible();
  await expect(page.getByRole('button', { name: '교재 파일 받기' })).toHaveCount(0);

  await admin.getByRole('link', { name: '다운로드', exact: true }).click();
  await expect(admin.getByRole('cell', { name: '전체 파일 수신 확인' })).toBeVisible();
  await admin.getByRole('link', { name: '분석', exact: true }).click();
  await admin.getByRole('combobox', { name: '교재', exact: true }).selectOption('summer');
  await admin.getByRole('button', { name: '필터 적용' }).click();
  const chart = admin.locator('section').filter({ has: admin.getByRole('heading', { name: '교재별 입금 확인 수량' }) });
  await chart.getByText('데이터 표').click();
  await expect(chart.getByRole('row', { name: '여름을 쓰는 시간 1' })).toBeVisible();
  await expect(chart.getByRole('row', { name: /봄을 쓰는 시간/ })).toHaveCount(0);
  await admin.close();
});

test('T07/D05: receipt endpoint rejects other sessions and cross-origin requests', async ({ browser, page, baseURL }) => {
  const origin = baseURL!;
  const post = (target: typeof page, data: object, source = origin) =>
    target.request.post('/api/demo/receipt', { data, headers: { Origin: source } });
  expect((await post(page, { action: 'issue', id: 'DEMO-101', consent: true })).status()).toBe(401);
  await page.goto('/demo/login');
  await page.getByRole('button', { name: '체험 회원으로 입장', exact: true }).click();
  await expect(page).toHaveURL(/\/demo\/library$/);
  expect((await post(page, { action: 'issue', id: 'DEMO-101', consent: true }, 'https://example.invalid')).status()).toBe(403);
  const issue = await post(page, { action: 'issue', id: 'DEMO-101', consent: true });
  expect(issue.ok()).toBe(true);
  const attempt = await issue.json();
  const other = await browser.newPage({ baseURL });
  await other.goto('/demo/login');
  await other.getByRole('button', { name: '체험 회원으로 입장', exact: true }).click();
  await expect(other).toHaveURL(/\/demo\/library$/);
  expect((await post(other, { action: 'transfer', ...attempt })).status()).toBe(403);
  await page.goto('/demo/library/DEMO-101/history');
  await expect(page.getByText('전체 파일 수신 확인 0회')).toBeVisible();
  await other.close();
});

test('AUTH-01: production mode without Supabase fails closed and never exposes the demo', async ({ playwright }) => {
  const production = 'http://127.0.0.1:3276';
  const page = await (await (await playwright.chromium.launch({ channel: 'chrome' })).newContext({ baseURL: production })).newPage();
  for (const path of ['/library', '/admin', '/orders/5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c']) {
    await page.goto(path);
    await expect(page).toHaveURL((url) => url.pathname === '/login' && url.searchParams.get('next') === path);
    await expect(page.getByRole('heading', { name: '로그인', level: 1 })).toBeVisible();
    await expect(page.getByText('로그인 서비스가 아직 설정되지 않았습니다.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Google로 계속하기' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: '데모 로그인' })).toHaveCount(0);
  }
  expect((await page.goto('/demo/login'))?.status()).toBe(404);
  expect((await page.goto('/demo/library'))?.status()).toBe(404);
  const api = page.request;
  expect((await api.post('/api/demo/receipt', { data: { action: 'issue', id: 'DEMO-101', consent: true }, headers: { Origin: production } })).status()).toBe(404);
  expect((await api.post('/api/downloads', { data: { action: 'issue', id: 'x', consent: true }, headers: { Origin: production } })).status()).toBe(401);
  expect((await api.post('/auth/logout', { headers: { Origin: 'https://example.invalid' }, maxRedirects: 0 })).status()).toBe(403);
  const logout = await api.post('/auth/logout', { headers: { Origin: production }, maxRedirects: 0 });
  expect(logout.status()).toBe(303);
  expect(logout.headers().location).toBe('/');
  const callback = await api.get('/auth/callback?code=forged&next=https://evil.example', { maxRedirects: 0 });
  expect(callback.status()).toBe(303);
  expect(callback.headers().location).toBe('/login?error=unconfigured');
  await page.goto('/books/bimoji-monthly-01');
  await expect(page.getByText('가격이 정해지지 않아 아직 주문을 받지 않습니다.')).toBeVisible();
  await expect(page.getByRole('button', { name: /주문/ })).toHaveCount(0);
  await page.goto('/samples');
  await expect(page.getByRole('heading', { name: '배포 준비 중' })).toBeVisible();
  for (const path of ['/', '/books']) {
    await page.goto(path);
    const footer = page.locator('footer');
    await expect(footer.getByRole('link', { name: '로그인', exact: true })).toBeVisible();
    await expect(footer).toContainText('월간 교재 12권 판매 준비 중 (가격 미정) · 무료 교정 워크북 배포 준비 중');
    await expect(footer).not.toContainText('프로토타입');
    await expect(footer).not.toContainText('데모');
    await expect(footer).not.toContainText('합성');
  }
  await expect(page.locator('body')).not.toContainText('데모');
  await page.context().browser()?.close();
});

test('AUTH-01/T18: Google OAuth PKCE flow, HttpOnly session, admin grant and revocation (local mock)', async ({ playwright }) => {
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  await control({ provider: 'google', admin: false, withOrder: false, consent: false, authorize: [], exchanges: [], logouts: [], rpc: [], storage: [] });
  const browser = await playwright.chromium.launch({ channel: 'chrome' });
  const context = await browser.newContext({ baseURL: app });
  const page = await context.newPage();

  await page.goto('/library');
  await expect(page).toHaveURL(`${app}/login?next=%2Flibrary`);
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await expect(page).toHaveURL(`${app}/library`);
  await expect(page.getByRole('heading', { name: '내 서재' })).toBeVisible();
  await expect(page.getByText('서재에 표시할 주문이 없습니다.')).toBeVisible();
  // Footer follows the verified session: account links, no sign-in link.
  const footer = page.locator('footer');
  await expect(footer.getByRole('link', { name: '내 서재', exact: true })).toBeVisible();
  await expect(footer.getByRole('button', { name: '로그아웃' })).toBeVisible();
  await expect(footer.getByRole('link', { name: '로그인', exact: true })).toHaveCount(0);

  const recorded = await (await fetch(`${mock}/__state`)).json();
  expect(recorded.authorize).toHaveLength(1);
  expect(recorded.authorize[0].provider).toBe('google');
  // Exact redirect URL: no query string, the return path travels in an HttpOnly cookie.
  expect(recorded.authorize[0].redirect_to).toBe(`${app}/auth/callback`);
  expect(recorded.authorize[0].code_challenge_method.toLowerCase()).toBe('s256');
  expect(recorded.exchanges).toEqual([{ pkce: true }]);
  const auth = (await context.cookies()).filter(({ name }) => name.startsWith('sb-'));
  expect(auth.length).toBeGreaterThan(0);
  for (const cookie of auth) {
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.sameSite).toBe('Lax');
  }

  expect((await page.goto('/admin'))?.status()).toBe(403);
  await control({ admin: true });
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: '관리자 · 요약' })).toBeVisible();
  await control({ admin: false });

  const stolen = await context.cookies();
  await page.goto('/library');
  await page.locator('main').getByRole('button', { name: '로그아웃' }).click();
  await expect(page).toHaveURL(`${app}/`);
  await expect(page.locator('footer').getByRole('link', { name: '로그인', exact: true })).toBeVisible();
  await expect(page.locator('footer').getByRole('button', { name: '로그아웃' })).toHaveCount(0);
  expect((await (await fetch(`${mock}/__state`)).json()).logouts).toEqual([{ scope: 'local', revoked: true }]);
  await page.goto('/library');
  await expect(page).toHaveURL(`${app}/login?next=%2Flibrary`);

  // Replaying the pre-logout cookies fails: the Auth server no longer knows the session.
  const replay = await browser.newContext({ baseURL: app });
  await replay.addCookies(stolen);
  const replayPage = await replay.newPage();
  await replayPage.goto('/library');
  await expect(replayPage).toHaveURL(`${app}/login?next=%2Flibrary`);

  // A non-Google identity is refused even if the Auth server issues a session.
  await control({ provider: 'email' });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await expect(page).toHaveURL(`${app}/login?error=google_only`);
  await expect(page.locator('main').getByRole('alert')).toContainText('Google 계정 로그인만 지원');

  // An open-redirect attempt through next= lands on the allowlisted default.
  await control({ provider: 'google' });
  await page.goto('/login?next=https%3A%2F%2Fevil.example%2F');
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await expect(page).toHaveURL(`${app}/library`);

  // The footer sign-out works from the F homepage too.
  await page.goto('/');
  await page.locator('footer').getByRole('button', { name: '로그아웃' }).click();
  await expect(page).toHaveURL(`${app}/`);
  await expect(page.locator('footer').getByRole('link', { name: '로그인', exact: true })).toBeVisible();
  await page.goto('/library');
  await expect(page).toHaveURL(`${app}/login?next=%2Flibrary`);
  await browser.close();
});

test('DL-01: paid PDF larger than 4.5 MB goes browser -> signed Storage URL, never through the app (local mock)', async ({ browser }) => {
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  await control({ provider: 'google', admin: false, withOrder: true, consent: false, rpc: [], storage: [] });
  const context = await browser.newContext({ baseURL: app });
  const page = await context.newPage();
  const appBodies: number[] = [];
  page.on('response', async (response) => {
    if (response.url().startsWith(`${app}/api/downloads`)) appBodies.push((await response.body()).length);
  });
  const order = '/orders/5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c';
  await page.goto(`/login?next=${encodeURIComponent(order)}`);
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await expect(page).toHaveURL(`${app}${order}`);
  // No owner-activated download notice: no download offered, no built-in legal text substituted.
  await expect(page.getByText('다운로드 안내가 확정되지 않아')).toBeVisible();
  await expect(page.getByRole('button', { name: '교재 파일 받기' })).toHaveCount(0);

  await control({ consent: true });
  await page.reload();
  await expect(page.getByText('TEST ONLY download notice')).toBeVisible();
  await page.getByRole('checkbox', { name: /mock-download-v1/ }).check();
  await page.getByRole('button', { name: '교재 파일 받기' }).click();
  await expect(page.getByRole('status')).toContainText('전체 파일을 수신했습니다', { timeout: 15_000 });
  const state = await (await fetch(`${mock}/__state`)).json();
  expect(state.rpc.map((call: { name: string }) => call.name)).toEqual(['issue_download', 'begin_download', 'finish_download']);
  expect(state.rpc[0].args.p_consent_document).toBe('mock-download-v1');
  expect(state.rpc[2].args.p_bytes).toBe(6 * 1024 * 1024);
  expect(state.storage).toEqual([{ signed: true, expiresIn: 60 }, { served: true, origin: app }]);
  expect(appBodies.length).toBe(3);
  for (const size of appBodies) expect(size).toBeLessThan(2048);
  const pdf = page.waitForEvent('download', { timeout: 10_000 });
  await page.getByRole('button', { name: 'PDF 저장' }).click();
  const saved = await pdf;
  expect(saved.suggestedFilename()).toBe('coconenne-CN-261211-TEST0001.pdf');
  expect((await import('node:fs')).statSync((await saved.path())!).size).toBe(6 * 1024 * 1024);
  await context.close();
});

test('CAT-01: sale state follows Supabase; the free workbook downloads straight from storage (local mock)', async ({ browser }) => {
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const page = await browser.newPage({ baseURL: app });
  try {
    await control({ products: [], consent: false });
    await page.goto('/samples');
    const link = page.getByRole('link', { name: '무료 워크북 PDF 받기 (20.1 MB)' });
    // Direct link to storage: the PDF never passes through the app.
    await expect(link).toHaveAttribute('href', `${mock}/free/test-free-workbook.pdf`);
    await expect(page.getByRole('heading', { name: '배포 준비 중' })).toHaveCount(0);
    await expect(page.locator('footer')).toContainText('월간 교재 12권 판매 준비 중 (가격 미정) · 무료 교정 워크북 배포 중');

    // TEST ONLY: a synthetic published row with a placeholder price of 1 KRW.
    await control({ products: [{ slug: 'bimoji-monthly-02', price_krw: 1 }] });
    await page.goto('/books/bimoji-monthly-02');
    await expect(page.getByText('구매 안내가 확정되지 않아 아직 주문을 받지 않습니다.')).toBeVisible();
    await expect(page.getByRole('button', { name: /주문/ })).toHaveCount(0);
    await expect(page.locator('footer')).toContainText('월간 교재 1권 판매 중 · 11권 준비 중');
    await page.goto('/books');
    await expect(page.getByRole('link', { name: /^2월호/ })).toContainText('₩1');
    await expect(page.getByRole('link', { name: /^3월호/ })).toContainText('판매 준비 중');
    await page.goto('/books/bimoji-monthly-03');
    await expect(page.getByText('가격이 정해지지 않아 아직 주문을 받지 않습니다.')).toBeVisible();
  } finally {
    await control({ products: [], consent: false });
    await page.close();
  }
});

