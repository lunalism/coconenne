// Texts, projects and pictures managed in Studio, on the server that keeps stored pages for visitors (3285). The rules of the
// database are in content-db.test.ts; here: what the operator does, and what a visitor sees before and after.
import { expect, test, type Browser, type Page } from './support/browser-test';
import { seedDiaries } from './support/diary-fixture.mjs';
import { mockOffer } from './support/mock-sales.mjs';
import { totp } from './support/totp.mjs';

const app = 'http://127.0.0.1:3285', mock = 'http://127.0.0.1:54329', shopUrl = 'https://example-shop.gumroad.com/l/sample';
const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
const html = async (page: Page, path: string) => { const answer = await page.request.get(`${app}${path}`); return { status: answer.status(), text: await answer.text() }; };

test.beforeEach(async () => {
  await control({ provider: 'google', resetMfa: true, grant: null, consent: true, products: [], shop: 'reset', compliance: 'reset', locales: 'reset', expireSessions: true, content: 'empty' });
  await seedDiaries(mock);
  await control({ locales: { en: true }, sales: { offers: [mockOffer('diary-000001', { url: shopUrl })] } });
});
test.afterAll(async () => { await control({ shop: 'reset', compliance: 'reset', locales: 'reset', consent: false, grant: null, resetMfa: true, expireSessions: true, sales: 'reset', content: 'reset' }); });

/** The operator, with every stored page of an earlier test put away through Studio's own button. */
async function operator(browser: Browser, width = 1200) {
  await control({ grant: { enroll_until: new Date(Date.now() + 30 * 60_000).toISOString(), revoked: false } });
  const context = await browser.newContext({ baseURL: app, viewport: { width, height: 900 } }), page = await context.newPage();
  await page.goto('/login?next=%2Fstudio');
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await page.getByLabel('인증 앱 이름').fill('content test');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp((await page.getByTestId('totp-secret').innerText()).trim()));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await expect(page).toHaveURL(`${app}/studio`);
  await page.goto('/studio/settings/site');
  await page.getByRole('button', { name: '방문자 화면 새로 고치기' }).click();
  await expect(page.locator('[data-refresh-site] [data-content-check]')).toHaveAttribute('data-content-check', 'current', { timeout: 15000 });
  return { context, page };
}
/** The change was noticed, and then stored: right after typing the page may still say “saved” about the text before. */
const saved = async (page: Page) => { const state = page.locator('[data-save-state]'); await expect(state).toHaveAttribute('data-save-state', /waiting|saving/); await expect(state).toHaveAttribute('data-save-state', 'saved', { timeout: 10000 }); };
async function publish(page: Page) {
  await page.getByRole('button', { name: '공개하기…' }).click();
  await page.locator('[data-publish-panel]').getByRole('button', { name: '지금 공개' }).click();
  await expect(page.locator('[data-content-check]')).toHaveAttribute('data-content-check', 'current', { timeout: 15000 });
}

test('CMS-WEB-01: a draft is seen by the operator only; publishing changes the stored page at once, in one language; an earlier version comes back', async ({ browser, page: visitor }) => {
  const { context, page } = await operator(browser), before = await html(visitor, '/');
  await page.goto('/studio/home');
  const title = page.locator('[data-field="ko.statement"] input'), old = await title.inputValue();
  expect(before.text).toContain(old);
  await title.fill('시험용 메인 제목입니다');
  await saved(page);
  expect((await html(visitor, '/')).text).not.toContain('시험용 메인 제목입니다');
  await visitor.context().addCookies([{ name: 'cn_draft', value: '1', url: app }]);
  await visitor.goto(`${app}/`);
  await expect(visitor.locator('h1')).not.toContainText('시험용');
  await expect(visitor.locator('[data-draft-bar]')).toHaveCount(0);
  await visitor.context().clearCookies();
  await page.getByRole('button', { name: '미리보기', exact: true }).click();
  await expect(page).toHaveURL(/\/studio\/preview/);
  const frame = page.frameLocator('iframe');
  await expect(frame.locator('h1').first()).toContainText('시험용 메인 제목입니다');
  await expect(frame.locator('[data-draft-bar]')).toBeVisible();
  await page.goto('/studio/home');
  await publish(page);
  expect((await html(visitor, '/')).text).toContain('시험용 메인 제목입니다');
  expect((await html(visitor, '/en')).text).not.toContain('시험용');
  for (const language of ['영어', '일본어']) await expect(page.getByRole('button', { name: `${language} · 번역 검토 필요` })).toBeVisible();
  // Back to the approved text, as a new version.
  await page.locator('[data-field="ko.statement"]').getByRole('button', { name: '처음 문구로' }).click();
  await saved(page);
  await publish(page);
  const after = await html(visitor, '/');
  expect(after.text).toContain(old);
  expect(after.text).not.toContain('시험용');
  await page.getByRole('button', { name: /이전 버전 \(2\)/ }).click();
  await page.locator('details').filter({ hasText: '버전 1' }).locator('summary').click();
  await page.getByRole('button', { name: '이 버전을 새 초안으로' }).last().click();
  await expect(title).toHaveValue('시험용 메인 제목입니다');
  expect((await html(visitor, '/')).text).not.toContain('시험용');
  await context.close();
});

test('CMS-WEB-02: a new project is nowhere until it is published, and nowhere again once hidden', async ({ browser, page: visitor }) => {
  const { context, page } = await operator(browser), name = '비밀 시험 프로젝트', places = ['/', '/projects', '/projects/secret-test', '/en/projects', '/rest'];
  await page.goto('/studio/projects');
  await page.getByLabel('프로젝트 이름').fill(name);
  await page.getByLabel(/주소에 쓸 영문 이름/).fill('secret-test');
  await page.getByRole('button', { name: '초안 만들기' }).click();
  await expect(page).toHaveURL(/\/studio\/projects\/secret-test$/);
  await page.locator('[data-field="ko.platform"] input').fill('시험 도구 · 웹');
  await page.locator('[data-field="ko.text"] textarea').first().fill('시험으로 만든 소개입니다.');
  await saved(page);
  const nowhere = async () => { for (const path of places) expect((await html(visitor, path)).text, path).not.toMatch(new RegExp(name)); expect((await html(visitor, '/projects/secret-test')).status).toBe(404);
    expect(await (await fetch(`${mock}/rest/v1/rpc/content_public?p_kind=project`)).text()).not.toContain('secret-test'); };
  await nowhere();
  await publish(page);
  expect((await html(visitor, '/projects')).text).toContain(name);
  const own = await html(visitor, '/projects/secret-test');
  expect([own.status, own.text.includes('시험으로 만든 소개입니다.')]).toEqual([200, true]);
  expect((await html(visitor, '/')).text).not.toContain(name); // not on the home page until chosen
  expect((await html(visitor, '/en/projects')).text).not.toContain(name); // no English text, so not on English pages
  expect((await html(visitor, '/en/projects/secret-test')).status).toBe(404);
  await page.goto('/studio/projects');
  const row = page.locator('[data-project-row="secret-test"]');
  await row.getByLabel('홈페이지').check();
  await row.getByRole('button', { name: `${name} 위로` }).click();
  await page.getByRole('button', { name: '순서 저장하고 바로 반영' }).click();
  await expect(page.locator('[data-content-check]')).toHaveAttribute('data-content-check', 'current', { timeout: 15000 });
  expect((await html(visitor, '/')).text).toContain(name);
  await page.goto('/studio/projects/secret-test');
  await page.getByRole('button', { name: '비공개로 바꾸기' }).click();
  await expect(page.locator('[data-content-check]')).toHaveAttribute('data-content-check', 'current', { timeout: 15000 });
  await nowhere();
  await context.close();
});

test('CMS-WEB-03: a planned publication opens by itself on a page that is already open; it can be taken back before', async ({ browser, page: visitor }) => {
  const { context, page } = await operator(browser);
  await page.goto('/studio/home?tab=site');
  await page.locator('[data-field="shared.notice_on"] input').check();
  await page.locator('[data-field="ko.notice_text"] input').fill('예약한 시험 공지');
  await saved(page);
  const plan = async () => {
    await page.getByRole('button', { name: '공개하기…' }).click();
    await page.getByLabel('공개 예약 (한국 시각)').fill(new Date(Date.now() + 9 * 3600_000 + 86_400_000).toISOString().slice(0, 16));
    await page.getByRole('button', { name: '예약하기' }).click();
    await expect(page.getByRole('button', { name: '예약 취소' })).toBeVisible();
  };
  await plan();
  await page.getByRole('button', { name: '예약 취소' }).click();
  await expect(page.getByRole('button', { name: '공개하기…' })).toBeVisible();
  await plan();
  await control({ content: { dueIn: 9000 } });
  await page.goto('/studio/settings/site');
  await page.getByRole('button', { name: '방문자 화면 새로 고치기' }).click();
  await expect(page.locator('[data-content-check]')).toHaveAttribute('data-content-check', 'current', { timeout: 8000 });
  // The real host still answers with its old copy for a few seconds after a change; the page must not settle for that one.
  const kept = (await html(visitor, '/about')).text;
  let old = 0;
  await visitor.route(`${app}/about`, (route) => (route.request().resourceType() === 'fetch' && old++ < 2 ? route.fulfill({ contentType: 'text/html', body: kept }) : route.continue()));
  await visitor.goto(`${app}/about`);
  await expect(visitor.locator('[data-site-notice]')).toHaveCount(0);
  await expect(visitor.locator('[data-site-notice]')).toHaveText('예약한 시험 공지', { timeout: 20000 });
  expect(old).toBeGreaterThan(2);
  expect((await html(visitor, '/books')).text).toContain('예약한 시험 공지');
  await context.close();
});

test('CMS-WEB-04: a picture is private until a published text uses it; something that is no picture is refused', async ({ browser, page: visitor }) => {
  const { context, page } = await operator(browser);
  await page.goto('/studio/media');
  const picture = Buffer.from(await page.evaluate(async () => { const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 900; const pen = canvas.getContext('2d')!; pen.fillStyle = '#789'; pen.fillRect(0, 0, 1200, 900); return canvas.toDataURL('image/png').split(',')[1]; }), 'base64');
  const input = page.locator('input[type=file]');
  await input.setInputFiles({ name: 'x.html', mimeType: 'text/html', buffer: Buffer.from('<script>1</script>') });
  await expect(page.getByRole('alert').filter({ hasText: '만 올릴 수 있습니다' })).toBeVisible();
  await input.setInputFiles({ name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('<script>1</script>') });
  await page.getByRole('button', { name: '올리기' }).click();
  await expect(page.getByRole('alert').filter({ hasText: '올리지 못했습니다' })).toBeVisible();
  await expect(page.locator('[data-media]')).toHaveCount(0);
  await input.setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: picture });
  await page.locator('[data-media-upload]').getByLabel('한국어 대체 텍스트').fill('회색 시험 그림');
  await page.getByRole('button', { name: '올리기' }).click();
  await expect(page.locator('[data-media]')).toHaveCount(1);
  const id = (await page.locator('[data-media]').getAttribute('data-media'))!, address = `${app}/api/media/${id}/480`;
  expect((await visitor.request.get(address)).status()).toBe(404);
  expect((await page.request.get(address)).status()).toBe(200);
  await page.goto('/studio/projects/fumiune');
  const field = page.locator('[data-field="shared.cover_media"]');
  await field.getByRole('button', { name: '파일 고르기' }).click();
  await field.getByRole('button', { name: /cover\.png/ }).click();
  await saved(page);
  expect((await visitor.request.get(address)).status()).toBe(404);
  await publish(page);
  const shown = await visitor.request.get(address);
  expect([shown.status(), shown.headers()['x-content-type-options'], /^image\/(webp|jpeg)$/.test(shown.headers()['content-type'])]).toEqual([200, 'nosniff', true]);
  await visitor.goto(`${app}/projects`);
  await expect(visitor.locator('[data-project="fumiune"] img')).toHaveAttribute('alt', '회색 시험 그림');
  await page.goto('/studio/media');
  await expect(page.locator('[data-media]').getByRole('button', { name: '보관' })).toBeDisabled();
  await context.close();
});

test('CMS-WEB-05: one text for all diaries: every target is listed first, then all change together', async ({ browser, page: visitor }) => {
  const { context, page } = await operator(browser);
  await page.goto('/studio/texts');
  const bulk = page.locator('[data-bulk-texts]'), count = Number((await bulk.locator('summary').first().innerText()).match(/대상 (\d+)개/)![1]);
  expect(count).toBeGreaterThan(5);
  await bulk.locator('[data-field="ko.subtitle"] input').fill('함께 바꾼 부제목');
  await bulk.getByRole('button', { name: '바뀔 내용 미리 보기' }).click();
  await expect(bulk.locator('[data-bulk-look] ins')).toHaveCount(count);
  await expect(bulk.getByRole('button', { name: '한꺼번에 공개' })).toBeDisabled();
  await bulk.getByLabel(`${count}개를 지금 공개합니다.`).check();
  await bulk.getByRole('button', { name: '한꺼번에 공개' }).click();
  await expect(bulk.locator('[data-content-check]')).toHaveAttribute('data-content-check', 'current', { timeout: 15000 });
  for (const slug of ['diary-000001', 'diary-000002']) expect((await html(visitor, `/products/${slug}`)).text).toContain('함께 바꾼 부제목');
  await context.close();
});

test('CMS-WEB-06: stopping a sale takes the button off the stored page at once; a hidden product is gone', async ({ browser, page: visitor }) => {
  const { context, page } = await operator(browser);
  await visitor.goto(`${app}/products/diary-000001`);
  await expect(visitor.locator('[data-offer-state] [data-offer=true]')).toHaveCount(1);
  await page.goto('/studio/links');
  const bulk = page.locator('[data-bulk-offers]');
  await bulk.locator('summary').click();
  await bulk.getByLabel('판매 상태').selectOption('stopped');
  await bulk.getByRole('button', { name: '바뀔 내용 미리 보기' }).click();
  await bulk.getByLabel('1개를 지금 바꿉니다.').check();
  await bulk.getByRole('button', { name: '한꺼번에 바꾸기' }).click();
  await expect(bulk.locator('[data-content-check]')).toHaveAttribute('data-content-check', 'current', { timeout: 15000 });
  await visitor.reload();
  await expect(visitor.locator('[data-offer-state] [data-offer=true]')).toHaveCount(0);
  // The original that stands in for a picture the storage does not send goes with the product, also for a page that is still open.
  const original = async (path: string) => (await visitor.request.get(`${app}/api/shop-picture${path}`, { maxRedirects: 0 })).status();
  expect(await original('/covers/diary-000001.jpg')).toBe(307); expect(await original('/covers/diary-000099.jpg'), 'not in the catalogue').toBe(404); expect(await original('/covers/bimoji-monthly-01.jpg')).toBe(307);
  const samples = [...(await html(visitor, '/products/diary-000001')).text.matchAll(/data-original="(\/previews\/diary\/[^"]+)"/g)].map((match) => match[1]); expect(samples.length).toBeGreaterThan(2); for (const path of samples) expect(await original(path), path).toBe(307);
  await page.goto('/studio/texts/product/diary-000001');
  await page.getByRole('button', { name: '비공개로 바꾸기' }).click();
  await expect(page.locator('[data-content-check]')).toHaveAttribute('data-content-check', 'current', { timeout: 15000 });
  expect((await html(visitor, '/products/diary-000001')).status).toBe(404); expect(await original('/covers/diary-000001.jpg')).toBe(404); expect(await original('/covers/bimoji-monthly-01.jpg')).toBe(307);
  expect((await html(visitor, '/diaries')).text).not.toContain('/products/diary-000001"');
  await context.close();
});

test('CMS-WEB-07: a second window never overwrites the first', async ({ browser }) => {
  const { context, page } = await operator(browser), other = await context.newPage();
  await page.goto('/studio/home');
  await page.locator('[data-field="ko.hero_line"] input').fill('첫 번째 창');
  await saved(page);
  await other.goto('/studio/home');
  await other.locator('[data-field="ko.hero_line"] input').fill('두 번째 창');
  await saved(other);
  // A page that has not started yet takes no typing: it would be shown and never stored.
  expect((await (await page.request.get(`${app}/studio/home`)).text())).toMatch(/<fieldset[^>]*disabled/);
  await page.locator('[data-field="ko.hero_line"] input').fill('다시 첫 번째 창');
  await expect(page.locator('[data-save-state]')).toHaveAttribute('data-save-state', 'stale', { timeout: 10000 });
  await expect(page.locator('[data-field="ko.hero_line"] input')).toHaveValue('다시 첫 번째 창');
  await other.reload();
  await expect(other.locator('[data-field="ko.hero_line"] input')).toHaveValue('두 번째 창');
  await context.close();
});

test('CMS-WEB-08: every new Studio page fits a phone; without the operator none opens', async ({ browser, page: visitor }) => {
  const paths = ['/studio/home', '/studio/home?tab=site', '/studio/projects', '/studio/projects/otf', '/studio/texts', '/studio/texts/series/bimoji-ko', '/studio/texts/product/bimoji-monthly-01', '/studio/media', '/studio/preview', '/studio/links'];
  for (const path of paths) { await visitor.goto(`${app}${path}`); await expect(visitor, path).toHaveURL(/\/login\?next=/); }
  const { context, page } = await operator(browser, 390);
  for (const path of paths) for (const width of [390, 320, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect((await page.goto(path))!.status(), path).toBe(200);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${path} ${width}`).toBeLessThanOrEqual(0);
    const headings = await page.locator('h1').count();
    expect(headings, path).toBe(1);
  }
  await context.close();
});

test('CMS-WEB-09: a page that was being made while the change was saved does not keep the old text', async ({ browser, page: visitor }) => {
  const { context, page } = await operator(browser);
  await page.goto('/studio/texts/colour/sage');
  await page.locator('[data-field="ko.name"] input').fill('경합 시험색');
  await saved(page);
  await page.getByRole('button', { name: '공개하기…' }).click();
  // Many first visits around the moment of publishing: each makes a stored page of its own.
  const paths = Array.from({ length: 24 }, (_, n) => `/products/diary-${String(n * 2 + 1).padStart(6, '0')}`);
  const visits = Promise.all(paths.map(async (path, n) => { await new Promise((done) => setTimeout(done, n * 12)); return html(visitor, path); }));
  await page.locator('[data-publish-panel]').getByRole('button', { name: '지금 공개' }).click();
  await visits;
  await expect(page.locator('[data-content-check]')).toHaveAttribute('data-content-check', 'current', { timeout: 15000 });
  await page.waitForTimeout(5500);
  const current = (await (await page.request.get(`${app}/diaries`)).text()).match(/colour-[a-z0-9]+/)![0];
  for (const path of paths) expect((await html(visitor, path)).text, path).toContain(current);
  await context.close();
});
