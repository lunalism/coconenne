import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, test, type Page } from './support/browser-test';
import { noticeTemplates } from '../lib/commerce/notice-templates.ts';
import { isWebKit, pressTab, watchPageErrors } from './support/browser.ts';
import { diaryCoverPath } from './support/diary-fixture.mjs';
import { signedIn } from './support/signed-in';

/**
 * A page path that renders a server action (from the build's action manifest). A direct action call must be posted to
 * such a page: with the storefront under the dynamic app/[locale] root, Next.js cannot forward a call made on an
 * unrelated page to the action's own page, and answers 409 without running it (i18n Phase 1).
 */
function actionPage(workers: Record<string, unknown>) {
  const paths = Object.keys(workers)
    .map((worker) => worker.replace(/^app\/\[locale\]/, '').replace(/\/page$/, '').replace(/\/\[\[\.\.\.[^\]]+\]\]/g, '') || '/')
    .filter((path) => !path.startsWith('/demo'));
  // Prefer a page without parameters; otherwise fill each [param] with a synthetic id (only the route must match).
  const path = paths.find((candidate) => !candidate.includes('[')) ?? paths[0]?.replace(/\[[^\]]+\]/g, '5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c');
  if (!path) throw new Error(`no page renders this action: ${Object.keys(workers).join(', ')}`);
  return path;
}

/** Every cover <img> on the page decoded (served through next/image) and keeps the A4 ratio. */
async function expectCoversLoaded(page: import('@playwright/test').Page) {
  const covers = page.locator('img[src*="covers"]');
  expect(await covers.count()).toBeGreaterThan(0);
  for (const cover of await covers.all()) {
    await cover.scrollIntoViewIfNeeded();
    await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    const [ratio, natural, src] = await cover.evaluate((img: HTMLImageElement) =>
      [img.offsetHeight / img.offsetWidth, /* the box itself: homepage covers may lean */ img.naturalHeight / img.naturalWidth, `${img.currentSrc} ${img.offsetWidth}x${img.offsetHeight} ${location.pathname} ${innerWidth}`] as const);
    // Workbook covers are A4 (1273/900); diary covers (DEC-067) are 3:4 (1200/900). Either way uncropped and undistorted.
    expect(Math.abs(natural - (/diary-/.test(src) ? 1200 / 900 : 1273 / 900))).toBeLessThan(0.02);
    expect(Math.abs(ratio - natural), src).toBeLessThan(0.02);
  }
}

/** Interior previews: `count` whole A4 pages, decoded, readable size, page numbers, and click-to-enlarge. */
async function expectPreviews(page: import('@playwright/test').Page, count: number, total: number, shot?: string) {
  const list = page.locator('main ol[aria-label$="미리 보기"]');
  const images = list.locator('img[src*="previews"]');
  await expect(images).toHaveCount(count);
  for (const image of await images.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    const box = (await image.boundingBox())!;
    expect(Math.abs(box.height / box.width - 1754 / 1241)).toBeLessThan(0.02);
    expect(box.width).toBeGreaterThanOrEqual(Math.min(300, page.viewportSize()!.width - 80)); // not a thumbnail
    expect((await image.getAttribute('alt'))?.length).toBeGreaterThan(10);
  }
  await expect(list.getByText(new RegExp(`^${total}쪽 중 \\d+쪽$`))).toHaveCount(count);
  await list.getByRole('link', { name: /크게 보기/ }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: /쪽 · / })).toHaveCount(count);
  await expect(dialog).toContainText(`${total}쪽 중`);
  await expectWholePage(page);
  if (shot) await page.screenshot({ path: shot });
  await dialog.getByRole('button', { name: '닫기' }).click();
  await expect(dialog).toHaveCount(0);
}

/** The viewer shows the entire, undistorted page inside the viewport with nothing to scroll, title and close visible. */
async function expectWholePage(page: import('@playwright/test').Page, ratio = 1754 / 1241) {
  const dialog = page.getByRole('dialog');
  const image = dialog.locator('[data-viewer-stage] img');
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  // Measure after the open transition has finished.
  await expect.poll(() => dialog.evaluate((root) => getComputedStyle(root).opacity === '1' && ['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(getComputedStyle(root).transform))).toBe(true);
  const fit = await dialog.evaluate((root) => {
    const stage = root.querySelector<HTMLElement>('[data-viewer-stage]')!;
    const img = stage.querySelector('img')!.getBoundingClientRect();
    const area = stage.getBoundingClientRect();
    const content = root.closest<HTMLElement>('section') ?? root;
    return {
      ratio: img.height / img.width, inViewport: img.top >= 0 && img.left >= 0 && img.bottom <= innerHeight + 0.5 && img.right <= innerWidth + 0.5,
      inStage: img.top >= area.top - 0.5 && img.bottom <= area.bottom + 0.5 && img.left >= area.left - 0.5 && img.right <= area.right + 0.5,
      stageScrolls: stage.scrollHeight > stage.clientHeight + 1 || stage.scrollWidth > stage.clientWidth + 1,
      dialogScrolls: content.scrollHeight > content.clientHeight + 1, contentBottom: content.getBoundingClientRect().bottom,
      height: img.height,
    };
  });
  expect(Math.abs(fit.ratio - ratio)).toBeLessThan(0.02);
  expect(fit, JSON.stringify(fit)).toMatchObject({ inViewport: true, inStage: true, stageScrolls: false, dialogScrolls: false });
  expect(fit.contentBottom).toBeLessThanOrEqual(page.viewportSize()!.height + 0.5);
  expect(fit.height).toBeGreaterThan(page.viewportSize()!.height * 0.45); // fitted to the screen, not a thumbnail
  for (const control of [dialog.getByRole('heading').first(), dialog.getByRole('button', { name: '닫기' })]) await expect(control).toBeInViewport();
}

/** Header navigation: on narrow screens the links sit behind the “메뉴” disclosure button. */
async function clickNav(page: import('@playwright/test').Page, name: string) {
  const toggle = page.getByRole('button', { name: '메뉴', exact: true });
  if (await toggle.isVisible()) await toggle.click();
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name, exact: true }).click();
}

/** Signed-out header (DEC-090): independent pages, then 내 서재 and a labelled 로그인; compact menu up to 1100 px. */
async function expectSignedOutHeader(page: import('@playwright/test').Page, width: number) {
  const header = page.locator('header');
  const nav = header.getByRole('navigation', { name: '주 메뉴' });
  const names = await nav.locator('a').evaluateAll((links) => links.map((link) => link.textContent!.replace('↗', '').trim()));
  expect(names).toEqual(['Mellow', '프로젝트', '교재와 다이어리', '소개', '내 서재']);
  // Independent pages only, and no Journal entry while no article is published.
  expect(await nav.locator('a').evaluateAll((links) => links.map((link) => link.getAttribute('href')))).toEqual(['/apps/mellow', '/projects', '/books', '/about', '/library']);
  // The links may be collapsed behind 메뉴 on narrow screens: read them regardless of visibility.
  await expect(nav.getByRole('link', { name: /^내 서재/, includeHidden: true })).toHaveAttribute('href', '/library');
  const login = header.getByRole('link', { name: '로그인', exact: true });
  await expect(login).toBeVisible();
  await expect(login).toHaveAttribute('href', '/login');
  expect(await nav.getByRole('link', { name: /^내 서재/, includeHidden: true }).evaluate((library, after) => !!(library.compareDocumentPosition(after as Node) & Node.DOCUMENT_POSITION_FOLLOWING), await login.elementHandle())).toBe(true);
  await expect(header.getByRole('button', { name: /^계정 메뉴/ })).toHaveCount(0);
  const toggle = header.getByRole('button', { name: '메뉴', exact: true });
  if (width > 1100) {
    await expect(toggle).toBeHidden();
    const [library, signIn] = [await nav.getByRole('link', { name: '내 서재', exact: true }).boundingBox(), await login.boundingBox()];
    expect(signIn!.x).toBeGreaterThan(library!.x + library!.width);
    return;
  }
  // Compact menu: keyboard opens it, Escape closes it and returns focus; text keeps its size and nothing overflows.
  await expect(nav.getByRole('link', { name: 'Mellow', exact: true })).toBeHidden();
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  for (const name of ['Mellow', '프로젝트', '교재와 다이어리', '소개', '내 서재']) await expect(nav.getByRole('link', { name, exact: true })).toBeInViewport();
  expect(await nav.getByRole('link', { name: '교재와 다이어리', exact: true }).evaluate((link) => parseFloat(getComputedStyle(link).fontSize))).toBeGreaterThanOrEqual(16);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toBeFocused();
  await expect(nav.getByRole('link', { name: 'Mellow', exact: true })).toBeHidden();
}

/**
 * Page frame: the document is exactly max(viewport, natural content height): a short page fills the viewport
 * with the footer at the bottom and no scrolling, a long page ends right after its last block. Header, main,
 * footer, notice and mobile CTA follow each other without overlap. Returns whether the page was short.
 */
async function expectPageFrame(page: import('@playwright/test').Page, label: string) {
  const frame = await page.evaluate(() => {
    const main = document.querySelector('main')!;
    const height = () => document.documentElement.scrollHeight;
    main.style.flexGrow = '0';
    const natural = height();
    main.style.flexGrow = '';
    // Measure at the end of the page, where a sticky bottom CTA sits at its place in the flow.
    window.scrollTo(0, height());
    const blocks = [...document.body.children].filter((node) => node instanceof HTMLElement && ['HEADER', 'MAIN', 'FOOTER', 'DIV'].includes(node.tagName)
      && getComputedStyle(node).display !== 'none' && getComputedStyle(node).position !== 'fixed' && node.getBoundingClientRect().height > 0)
      .map((node) => { const box = node.getBoundingClientRect(); return { name: node.tagName.toLowerCase() + (node.className ? `.${String(node.className).split('_').pop()}` : ''), top: box.top + scrollY, bottom: box.bottom + scrollY }; });
    const footer = document.querySelector('footer')!.getBoundingClientRect();
    return { natural, actual: height(), viewport: innerHeight, blocks, footerBottom: footer.bottom + scrollY };
  });
  const detail = `${label}: ${JSON.stringify(frame)}`;
  expect(Math.abs(frame.actual - Math.max(frame.viewport, frame.natural)), detail).toBeLessThanOrEqual(1);
  for (let index = 1; index < frame.blocks.length; index++) expect(frame.blocks[index].top, detail).toBeGreaterThanOrEqual(frame.blocks[index - 1].bottom - 1);
  expect(Math.abs(frame.blocks.at(-1)!.bottom - frame.actual), detail).toBeLessThanOrEqual(1);
  const short = frame.natural <= frame.viewport;
  // Short page: the footer group sits at the bottom of the viewport.
  if (short) expect(Math.abs(frame.blocks.at(-1)!.bottom - frame.viewport), detail).toBeLessThanOrEqual(1);
  return short;
}

async function expectTypography(page: import('@playwright/test').Page) {
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    const family = (selector: string) => getComputedStyle(document.querySelector(selector)!).fontFamily;
    return {
      loaded: [...document.fonts].filter((face) => /^pretendard$/i.test(face.family) && face.status === 'loaded').map((face) => face.weight).sort(),
      body: family('body'), heading: family('h1'), header: family('header a'), footer: family('footer a'),
      japanese: [...document.querySelectorAll('main [lang="ja"]')].filter((node) => !node.closest('[data-specimen]')).map((node) => getComputedStyle(node).fontFamily),
    };
  });
  // Slices of the variable font: some are loaded, and never the whole set.
  expect(fonts.loaded.length).toBeGreaterThan(3);
  expect(fonts.loaded.length).toBeLessThan(60);
  for (const value of [fonts.body, fonts.heading]) expect(value).toMatch(/^pretendard, "pretendard Fallback", "Hiragino Sans"/i);
  expect(fonts.header).toMatch(/^Georgia/);
  expect(fonts.footer).toMatch(/^Georgia/);
  for (const value of fonts.japanese) expect(value).toMatch(/^"Hiragino Sans"/);
}

test('T01: storefront, real catalog, free workbook and FUMIUNE work on desktop and 360px', async ({ page }, info) => {
  const errors: string[] = [];
  await watchPageErrors(page, errors);
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('일상의 작은 순간을 발견하고');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await expectCoversLoaded(page);
    await expectTypography(page);
    await page.screenshot({ path: info.outputPath(`storefront-${width}.png`), fullPage: true });
    await pressTab(page);
    await expect(page.getByRole('link', { name: '본문 바로가기' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();
    await expectSignedOutHeader(page, width);
    const monthly = page.locator('[data-shelf="monthly"]');
    // This server has no Supabase settings: the shelf must not call the workbooks unfinished.
    await expect(monthly).toContainText('판매 상태를 확인하지 못했습니다');
    await expect(monthly).not.toContainText('₩');
    await page.locator('[data-shelf="bimojiFree"]').click();
    await expect(page).toHaveURL(/\/free-workbook$/);
    await page.goto('/');
    await page.locator('main').getByRole('link', { name: '다이어리 고르기', exact: true }).click();
    await expect(page).toHaveURL(/\/diaries$/);
    await page.goto('/');
    await monthly.click();
    await expect(page).toHaveURL(/\/books$/);
    await expect(page.locator('main').getByRole('link', { name: /월호/ })).toHaveCount(12);
    await expectCoversLoaded(page);
    await page.screenshot({ path: info.outputPath(`books-${width}.png`), fullPage: true });
    await page.getByRole('link', { name: /^1월호/ }).click();
    await expect(page.getByRole('heading', { name: '365일 일본어 바른 글씨 습관 — 1월호', level: 1 })).toBeVisible();
    await expect(page).toHaveTitle('일본어 글씨 교정 교재 PDF 1월호 | 365일 일본어 바른 글씨 습관');
    await expect(page.getByText('A4 PDF · 95쪽 (연습 93쪽)')).toBeVisible();
    await expect(page.getByRole('heading', { name: '판매 준비 중' })).toBeVisible();
    await expect(page.getByRole('button', { name: /주문/ })).toHaveCount(0);
    await expectCoversLoaded(page);
    await expect(page.getByRole('heading', { name: '1월호 미리 보기' })).toBeVisible();
    await expectPreviews(page, 4, 95, info.outputPath(`issue-enlarged-${width}.png`));
    await expect(page.getByText('今年は新しいことに挑戦したいです。')).toBeVisible();
    await expectTypography(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: info.outputPath(`issue-${width}.png`), fullPage: true });
    // The free workbook, workbooks and diaries share one menu entry with tabs inside.
    await clickNav(page, '교재와 다이어리');
    await page.locator('main').getByRole('navigation', { name: '교재와 다이어리' }).getByRole('link', { name: '무료 교재', exact: true }).click();
    await expect(page.getByRole('heading', { name: '하루 한 장, 일본어 손글씨 교정', level: 1 })).toBeVisible();
    await expect(page).toHaveTitle('하루 한 장, 일본어 손글씨 교정 · coconenne');
    await expect(page.getByText('A4 PDF · 83쪽 · 20.1 MB')).toBeVisible();
    await expect(page.getByRole('heading', { name: '배포 준비 중' })).toBeVisible();
    await expect(page.getByRole('link', { name: /PDF 받기/ })).toHaveCount(0);
    await expectCoversLoaded(page);
    await expectPreviews(page, 6, 83, info.outputPath(`free-enlarged-${width}.png`));
    await expect(page.getByRole('heading', { name: '이렇게 사용하세요' })).toBeVisible();
    await expect(page.locator('main')).not.toContainText('저장소');
    await expectTypography(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: info.outputPath(`free-workbook-${width}.png`), fullPage: true });
    // Captions quote long Japanese sentences that differ per issue: none may widen the page.
    for (let month = 1; month <= 12; month++) {
      await page.goto(`/books/bimoji-monthly-${String(month).padStart(2, '0')}`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${month}월호 at ${width}px`).toBe(width);
    }
    await clickNav(page, '프로젝트');
    await page.locator('[data-project="fumiune"]').getByRole('link', { name: 'FUMIUNE' }).click();
    await expect(page.getByRole('heading', { name: '개발 현황' })).toBeVisible();
  }
  // The free workbook moved from /samples (DEC-040): old links get a permanent redirect, query kept.
  for (const [from, to] of [['/samples', '/free-workbook'], ['/samples?from=old', '/free-workbook?from=old']]) {
    const moved = await page.request.get(from, { maxRedirects: 0 });
    expect(moved.status()).toBe(308);
    expect(moved.headers().location).toBe(to);
  }
  await page.goto('/samples');
  await expect(page).toHaveURL(/\/free-workbook$/);
  await expect(page.getByRole('heading', { name: '하루 한 장, 일본어 손글씨 교정', level: 1 })).toBeVisible();
  await page.goto('/books');
  await expect(page.locator('main').getByRole('navigation', { name: '교재와 다이어리' }).getByRole('link', { name: '무료 교재', exact: true })).toHaveAttribute('href', '/free-workbook');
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
  await expect(page.locator('main').getByRole('status')).toContainText('전체 파일을 수신했습니다');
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

test('AUTH-01: production mode without Supabase fails closed and never exposes the demo', async ({ browser }) => {
  const production = 'http://127.0.0.1:3276';
  // Own context on the runner-managed browser (closed by Playwright on success, failure or interruption).
  const page = await (await browser.newContext({ baseURL: production })).newPage();
  // The old /admin location is gone: plain 404, no redirect, nothing pointing at the new location.
  for (const path of ['/admin', '/admin/orders', '/admin/mfa']) {
    const response = await page.request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(404);
    expect(response.headers().location, path).toBeUndefined();
    expect((await response.text()).toLowerCase(), path).not.toContain('studio');
  }
  for (const path of ['/library', '/studio', '/studio/mfa', '/studio/settings/security', '/orders/5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c']) {
    await page.goto(path);
    await expect(page).toHaveURL((url) => url.pathname === '/login' && url.searchParams.get('next') === path);
    await expect(page.getByRole('heading', { name: '내 서재로 들어가기', level: 1 })).toBeVisible();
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
  await page.goto('/free-workbook');
  await expect(page.getByRole('heading', { name: '배포 준비 중' })).toBeVisible();
  for (const path of ['/', '/books']) {
    await page.goto(path);
    const footer = page.locator('footer');
    await expect(footer.getByRole('link', { name: '로그인', exact: true })).toBeVisible();
    await expect(footer).toContainText('월간 교재 12권 판매 준비 중 · 무료 교정 워크북 배포 준비 중');
    await expect(footer).not.toContainText('프로토타입');
    await expect(footer).not.toContainText('데모');
    await expect(footer).not.toContainText('합성');
  }
  await expect(page.locator('body')).not.toContainText('데모');
  await page.context().close();
});

test('AUTH-01/T18: Google OAuth PKCE flow, HttpOnly session, admin grant and revocation (local mock)', async ({ browser }, info) => {
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  await control({ provider: 'google', resetMfa: true, withOrder: false, consent: false, authorize: [], exchanges: [], logouts: [], rpc: [], storage: [] });
  const context = await browser.newContext({ baseURL: app }); // runner-managed browser; this context is isolated
  const page = await context.newPage();
  // PRIV-01: the mock user carries Google-shaped photo metadata. The app must never fetch or emit it.
  const photoRequests: string[] = [];
  await context.route(/googleusercontent\.com/, (route) => { photoRequests.push(route.request().url()); return route.abort(); });
  const appBodies: string[] = [];
  page.on('response', async (response) => {
    if (!response.url().startsWith(app)) return;
    const type = response.headers()['content-type'] ?? '';
    if (/html|x-component|json|javascript/.test(type)) appBodies.push(await response.text().catch(() => ''));
  });

  await page.goto('/library');
  await expect(page).toHaveURL(`${app}/login?next=%2Flibrary`);
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await expect(page).toHaveURL(`${app}/library`);
  await expect(page.getByRole('heading', { name: '내 서재' })).toBeVisible();
  await expect(page.getByText('서재에 표시할 주문이 없습니다.')).toBeVisible();
  // The empty library is a short page: footer at the bottom, no scroll, at desktop and phone sizes.
  for (const viewport of [{ width: 1280, height: 720 }, { width: 1280, height: 600 }, { width: 360, height: 740 }, { width: 360, height: 568 }]) {
    await page.setViewportSize(viewport);
    await expectPageFrame(page, `empty library at ${viewport.width}×${viewport.height}`);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  // Footer follows the verified session: account links, no sign-in link.
  const footer = page.locator('footer');
  await expect(footer.getByRole('link', { name: '내 서재', exact: true })).toBeVisible();
  await expect(footer.getByRole('button', { name: '로그아웃' })).toBeVisible();
  await expect(footer.getByRole('link', { name: '로그인', exact: true })).toHaveCount(0);
  // Header: no sign-in link; 내 서재 stays; an account button with the initial (no photo) opens name, email and logout.
  const header = page.locator('header');
  await expect(header.getByRole('link', { name: '로그인', exact: true })).toHaveCount(0);
  await expect(header.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '내 서재', exact: true })).toBeVisible();
  const account = header.getByRole('button', { name: '계정 메뉴: Synthetic Google User' });
  await expect(account).toBeVisible();
  await expect(account).toHaveText('S');
  await expect(account.locator('img')).toHaveCount(0);
  await expect(account).toHaveAttribute('aria-haspopup', 'menu');
  await account.focus();
  await page.keyboard.press('Enter');
  const accountMenu = page.getByRole('menu');
  await expect(accountMenu).toBeVisible();
  await expect(accountMenu).toContainText('Synthetic Google User');
  await expect(accountMenu).toContainText('reader@example.test');
  await expect(accountMenu.getByRole('menuitem', { name: '로그아웃' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('header-signed-in-menu.png') });
  await page.keyboard.press('Escape');
  await expect(accountMenu).toBeHidden();
  await expect(account).toBeFocused();
  // Only display fields reach the client: no token-like strings in the page.
  const html = await page.content();
  expect(html).not.toMatch(/access_token|refresh_token|eyJ[\w-]{10,}\.[\w-]{10,}/);
  // PRIV-01: no profile photo (URL, field names) and no Google account id in rendered pages or app responses.
  await page.reload();
  await expect(account).toBeVisible();
  for (const body of [html, await page.content(), ...appBodies]) {
    expect(body).not.toMatch(/googleusercontent|synthetic-test-photo|avatar_url|"picture"|100000000000000000001/);
  }
  expect(appBodies.length).toBeGreaterThan(2);
  expect(photoRequests).toEqual([]);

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

  // No operator grant: 403 on the studio and its second-factor step (STUDIO-UI covers granted users).
  for (const path of ['/studio', '/studio/mfa', '/studio/settings', '/studio/settings/security']) expect((await page.goto(path))?.status(), path).toBe(403);
  expect((await page.goto('/admin'))?.status()).toBe(404);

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

  // Header sign-out on a narrow screen: brand, account button and 메뉴 fit; logout from the account menu.
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/books');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  for (const control of [page.getByRole('button', { name: /^계정 메뉴/ }), page.getByRole('button', { name: '메뉴', exact: true })]) await expect(control).toBeInViewport();
  await page.screenshot({ path: info.outputPath('header-signed-in-360.png') });
  await page.getByRole('button', { name: '메뉴', exact: true }).click();
  await expect(page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '내 서재', exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('header-menu-open-360.png') });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^계정 메뉴/ }).click();
  await page.getByRole('menu').getByRole('menuitem', { name: '로그아웃' }).click();
  await expect(page).toHaveURL(`${app}/`);
  await expect(page.locator('header').getByRole('link', { name: '로그인', exact: true })).toBeVisible();
  await expect(page.locator('header').getByRole('button', { name: /^계정 메뉴/ })).toHaveCount(0);
  await page.goto('/library');
  await expect(page).toHaveURL(`${app}/login?next=%2Flibrary`);
  await page.setViewportSize({ width: 1280, height: 720 });

  // The footer sign-out works from the homepage too.
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await expect(page).toHaveURL(`${app}/library`);
  await page.goto('/');
  await page.locator('footer').getByRole('button', { name: '로그아웃' }).click();
  await expect(page).toHaveURL(`${app}/`);
  await expect(page.locator('footer').getByRole('link', { name: '로그인', exact: true })).toBeVisible();
  await page.goto('/library');
  await expect(page).toHaveURL(`${app}/login?next=%2Flibrary`);
  await context.close();
});

test('STUDIO-UI: /studio needs grant + app-verified TOTP (aal2); enrolment window, direct calls, lockout and audit (local mock)', async ({ browser }, info) => {
  test.setTimeout(90_000); // dozens of sign-ins and pages in one story: 10 seconds alone in WebKit, three times that beside other suites
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  const { totp } = await import('./support/totp.mjs');
  await control({ provider: 'google', resetMfa: true, withOrder: false, consent: false, authorize: [], exchanges: [], logouts: [], rpc: [], storage: [] });
  const signIn = async (next: string) => {
    const context = await browser.newContext({ baseURL: app, viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(`/login?next=${encodeURIComponent(next)}`);
    await page.getByRole('button', { name: 'Google로 계속하기' }).click();
    return { context, page };
  };
  // Server actions answer a POST with their id on any route; call each studio action directly.
  const manifest = JSON.parse(readFileSync(join(process.cwd(), '.next/server/server-reference-manifest.json'), 'utf8')) as
    { node: Record<string, { filename: string; exportedName: string; workers: Record<string, unknown> }> };
  const actionId = (file: string, name: string) => Object.entries(manifest.node).find(([, entry]) => entry.filename === file && entry.exportedName === name)![0];
  // React's reply encoding: part "0" is the argument list, "$K1" points at the FormData whose fields are prefixed "1_".
  // Leading arguments stand in for .bind() values, which a caller controls entirely.
  const callAction = async (page: Page, id: string, fields: Record<string, string>, leading: unknown[] = []) => {
    const response = await page.request.post(actionPage(manifest.node[id].workers), {
      headers: { 'Next-Action': id, Origin: app }, maxRedirects: 0,
      multipart: { 0: JSON.stringify([...leading, '$K1']), ...Object.fromEntries(Object.entries(fields).map(([key, value]) => [`1_${key}`, value])) },
    });
    expect(response.headers()['x-nextjs-action-not-found'], 'the action ran').toBeUndefined();
    return response;
  };
  const accessChecks = async () => (await mockState()).rpc.filter((call: { name: string }) => call.name === 'studio_access').length;
  // /studio/mfa uses the login page's centred frame: block ≤ 440 px, centred heading and description,
  // left-aligned form, full-width submit, no sideways overflow and natural vertical scrolling.
  const expectMfaFrame = async (target: Page, label: string) => {
    const frame = await target.evaluate(() => {
      const block = document.querySelector('section[aria-labelledby="mfa-title"]')!;
      const box = block.getBoundingClientRect();
      const form = block.querySelector('form:not([action="/auth/logout"])');
      const submit = form?.querySelector('button[type="submit"]')?.getBoundingClientRect();
      const formBox = form?.getBoundingClientRect();
      const alerts = [...block.querySelectorAll('[role="alert"]')].map((node) => getComputedStyle(node).textAlign);
      return {
        width: box.width, offCentre: Math.abs((box.left + box.right) / 2 - document.documentElement.clientWidth / 2),
        heading: getComputedStyle(block.querySelector('h1')!).textAlign, lede: getComputedStyle(block.querySelector('h1 + p')!).textAlign,
        form: form ? getComputedStyle(form).textAlign : 'left', fullWidth: !submit || !formBox || Math.abs(submit.width - formBox.width) < 1,
        alerts, overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        scrollLocked: [document.documentElement, document.body].some((node) => getComputedStyle(node).overflowY === 'hidden'),
      };
    });
    expect(frame.width, label).toBeLessThanOrEqual(440);
    expect(frame.offCentre, label).toBeLessThan(2);
    expect([frame.heading, frame.lede], label).toEqual(['center', 'center']);
    expect(frame.form, label).toBe('left');
    expect(frame.fullWidth, label).toBe(true);
    expect(frame.alerts.every((align) => align === 'left'), label).toBe(true);
    expect(frame.overflowX, label).toBe(false);
    expect(frame.scrollLocked, label).toBe(false);
  };

  // 1. Granted but no factor and no window: the studio sends the user to the second-factor step, which is closed.
  await control({ grant: { enroll_until: null, revoked: false } });
  const { context: first, page } = await signIn('/studio/orders');
  await expect(page).toHaveURL(`${app}/studio/mfa?next=%2Fstudio%2Forders`);
  await expect(page.getByRole('heading', { name: '관리자 2단계 인증', level: 1 })).toBeVisible();
  await expectMfaFrame(page, 'closed');
  await expect(page.locator('main').getByRole('status')).toContainText('등록 기간도 열려 있지 않습니다');
  await expect(page.getByRole('button', { name: '인증 앱 등록 시작' })).toHaveCount(0);
  for (const path of ['/studio', '/studio/products', '/studio/audit', '/studio/settings/security']) {
    await page.goto(path);
    await expect(page).toHaveURL(`${app}/studio/mfa?next=${encodeURIComponent(path)}`);
  }
  // /studio/settings authorizes before redirecting, so it also stops at the second-factor step.
  await page.goto('/studio/settings');
  await expect(page).toHaveURL(`${app}/studio/mfa?next=${encodeURIComponent('/studio/settings/security')}`);
  // Direct calls to studio actions at aal1 change nothing: no operator RPC is even attempted.
  for (const [name, args] of [['confirmPayment', ['5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c']], ['setProductStatus', ['bimoji-monthly-01', 'published']],
    ['renameFactor', ['5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c']]] as const) {
    const response = await callAction(page, actionId('app/[locale]/studio/actions.ts', name), { evidence: 'forged', matched: 'on', amount: '1', label: 'forged' }, [...args]);
    expect(response.status(), name).toBeLessThan(500);
  }
  // Prices, payment accounts and product registration: refused before any operator RPC as well.
  for (const [file, name, args] of [['app/[locale]/studio/actions.ts', 'setProductPrice', ['bimoji-monthly-01']], ['app/[locale]/studio/actions.ts', 'savePaymentAccount', [null]],
    ['app/[locale]/studio/actions.ts', 'setPaymentAccountStatus', ['5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c', 'active']], ['app/[locale]/studio/products/actions.ts', 'saveCategory', [null]]] as const) {
    const response = await callAction(page, actionId(file, name), { price: '1', bank: 'forged', number: '000000', holder: 'forged', title: 'forged', code: 'forged', name: 'forged', kind: 'workbook' }, [...args]);
    expect(response.status(), name).toBeLessThan(500);
  }
  // Enrolment cannot be started outside the window, even by calling the action directly. The action
  // does run (it asks the database for this user's state) and then refuses.
  const before = await accessChecks();
  await callAction(page, actionId('app/[locale]/studio/mfa/actions.ts', 'startEnrollment'), {}, [{}]);
  expect(await accessChecks()).toBeGreaterThan(before);
  let recorded = await mockState();
  for (const name of ['confirm_payment', 'set_product_status', 'studio_mfa_register', 'studio_factor_rename', 'studio_set_product_price',
    'studio_payment_account_save', 'studio_payment_account_set_status', 'studio_create_product', 'studio_category_save']) {
    expect(recorded.rpc.map((call: { name: string }) => call.name)).not.toContain(name);
  }
  expect(recorded.factors).toEqual([]);

  // 2. Owner opens a 30-minute window: enrol, see QR + key, a wrong code is counted, the right one opens the studio.
  await control({ grant: { enroll_until: new Date(Date.now() + 30 * 60_000).toISOString(), revoked: false } });
  await page.goto('/studio/mfa?next=%2Fstudio%2Faudit');
  await expectMfaFrame(page, 'enrol: name step');
  // The name is required (the browser blocks an empty submit) and is what the selector shows later.
  const labelField = page.getByLabel('인증 앱 이름');
  await expect(labelField).toHaveAttribute('required', '');
  await labelField.fill('coconenne studio 2026-12-11T07:51');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  const qr = page.getByRole('img', { name: '인증 앱 등록용 QR 코드' });
  await expect(qr).toBeVisible();
  expect(await qr.getAttribute('src')).toMatch(/^data:image\/svg\+xml;base64,/);
  const secret = (await page.getByTestId('totp-secret').innerText()).trim();
  expect(secret).toMatch(/^[A-Z2-7]{32}$/);
  await expectMfaFrame(page, 'enrol: QR step 1440');
  await page.screenshot({ path: info.outputPath('studio-mfa-enroll-1440.png'), fullPage: true });
  // Short desktop and phone: the QR step is taller than the screen and scrolls naturally to the submit button.
  for (const viewport of [{ width: 1280, height: 600 }, { width: 360, height: 740 }]) {
    await page.setViewportSize(viewport);
    await expectMfaFrame(page, `enrol: QR step ${viewport.width}x${viewport.height}`);
    expect(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight)).toBe(true);
    await page.getByRole('button', { name: '등록 확인' }).scrollIntoViewIfNeeded();
    await expect(page.getByRole('button', { name: '등록 확인' })).toBeInViewport();
    await page.screenshot({ path: info.outputPath(`studio-mfa-enroll-${viewport.width}x${viewport.height}.png`), fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const code = page.getByLabel('인증 앱의 6자리 코드');
  const wrong = (valid: string) => String((Number(valid) + 500_000) % 1_000_000).padStart(6, '0');
  await code.fill(wrong(totp(secret)));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText('코드가 맞지 않거나 만료되었습니다. 남은 시도 4회.');
  await code.fill(totp(secret));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await expect(page).toHaveURL(`${app}/studio/audit`);
  await expect(page.getByRole('heading', { name: '감사 기록', exact: true, level: 1 })).toBeVisible();
  const auditTable = page.locator('table');
  for (const label of ['2단계 인증 시도', '인증 앱 승인', '2단계 인증 완료']) await expect(auditTable).toContainText(label);
  await expect(auditTable).not.toContainText('@');
  await page.getByLabel('세부 작업').selectOption('studio_mfa_factor_approved');
  await page.getByRole('button', { name: '필터 적용' }).click();
  await expect(page).toHaveURL(/kind=studio_mfa_factor_approved/);
  await expect(auditTable.locator('tbody tr')).toHaveCount(1);
  await page.screenshot({ path: info.outputPath('studio-audit-1440.png'), fullPage: true });
  await page.setViewportSize({ width: 360, height: 740 });
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 360);
  await page.screenshot({ path: info.outputPath('studio-audit-360.png'), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const tab of ['요약', '주문·입금', '상품', '다운로드']) {
    await page.getByRole('navigation', { name: '운영 메뉴' }).getByRole('link', { name: tab, exact: true }).click();
    await expect(page.getByRole('heading', { name: tab, exact: true, level: 1 })).toBeVisible();
  }

  // Dashboard aggregates (studio_metrics) for the verified operator, on Asia/Seoul days.
  const seoulToday = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  const shift = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const lastMetrics = async () => (await mockState()).rpc.filter((call: { name: string }) => call.name === 'studio_metrics').at(-1)?.args;
  await page.goto('/studio');
  expect(await lastMetrics()).toEqual({ p_from: shift(seoulToday, -29), p_to: seoulToday, p_product: null });
  await expect(page.getByText('선택 기간에 입금 확인 기록이 없습니다.')).toBeVisible(); // honest empty state, no invented numbers
  await expect(page.getByText('아직 주문이 없습니다.')).toBeVisible();
  await page.getByRole('group', { name: '기간' }).getByRole('link', { name: '7일' }).click();
  await expect(page).toHaveURL(`${app}/studio?range=7d`);
  expect(await lastMetrics()).toEqual({ p_from: shift(seoulToday, -6), p_to: seoulToday, p_product: null });
  await expect(page.getByLabel('시작일')).toBeHidden(); // date inputs appear only for a custom range
  await page.getByText('직접 선택', { exact: true }).click();
  await page.getByLabel('시작일').fill('2026-12-01');
  await page.getByLabel('종료일').fill('2026-12-01');
  await page.getByRole('button', { name: '적용', exact: true }).click();
  await expect(page).toHaveURL(`${app}/studio?from=2026-12-01&to=2026-12-01`);
  expect(await lastMetrics()).toEqual({ p_from: '2026-12-01', p_to: '2026-12-01', p_product: null });
  await page.goto('/studio?from=2026-12-10&to=2026-12-01');
  await expect(page.getByText('입력한 기간을 읽을 수 없어 최근 30일을 표시합니다')).toBeVisible();
  expect(await lastMetrics()).toEqual({ p_from: shift(seoulToday, -29), p_to: seoulToday, p_product: null });
  // Product filter: only an existing slug reaches the database; unknown values are dropped.
  await control({ products: [{ id: '0f0e0d0c-0b0a-4908-8706-050403020100', slug: 'bimoji-monthly-01', title: 'TEST ONLY 1월호' }] });
  await page.goto('/studio/orders?range=7d&product=bimoji-monthly-01&status=awaiting_payment');
  expect(await lastMetrics()).toEqual({ p_from: shift(seoulToday, -6), p_to: seoulToday, p_product: 'bimoji-monthly-01' });
  await expect(page.getByRole('combobox', { name: '교재' })).toHaveValue('bimoji-monthly-01');
  await expect(page.getByRole('combobox', { name: '상태' })).toHaveValue('awaiting_payment');
  await page.goto('/studio/downloads?product=../../etc');
  expect((await lastMetrics()).p_product).toBeNull();
  await control({ products: [] });
  // The aggregate call fails (e.g. before its migration): an error panel with the code only; order handling still renders.
  await control({ metricsFail: true });
  await page.goto('/studio/orders');
  await expect(page.locator('main').getByRole('alert').filter({ hasText: '불러오지 못했습니다' })).toContainText('PGRST202');
  await expect(page.getByRole('heading', { name: '주문 목록' })).toBeVisible();
  await control({ metricsFail: false });
  // 방문 분석 (Umami, read server-side with the secret key, only for the verified operator).
  await control({ umamiCalls: [], umamiMode: 'ok' });
  await page.goto('/studio');
  const countries = page.locator('section', { has: page.getByRole('heading', { name: /방문 국가 상위 5/ }) });
  // API mode (this server has a reader key). Top five on a fixed 0–100% scale of all visitors; nothing derived; no 명.
  await expect(countries.getByRole('listitem')).toHaveText([/대한민국\s*60 · 60\.0%/, /일본\s*20 · 20\.0%/, /미국/, /대만/, /독일/]);
  const barWidths = await countries.locator('li [aria-hidden="true"] > span').evaluateAll((bars) => bars.map((bar) => (bar as HTMLElement).style.width));
  expect(barWidths).toEqual(['60%', '20%', '8%', '5%', '3%']);
  await expect(countries.getByRole('listitem').filter({ hasText: '알 수 없음' })).toHaveCount(0);
  await expect(countries.getByRole('listitem').filter({ hasText: '그 밖의 국가' })).toHaveCount(0);
  await expect(countries).not.toContainText('명');
  await expect(countries).toContainText('Umami 추정');
  await page.getByRole('navigation', { name: '운영 메뉴' }).getByRole('link', { name: '방문 분석', exact: true }).click();
  await expect(page.getByRole('heading', { name: '방문 분석', exact: true, level: 1 })).toBeVisible();
  await expect(page.locator('main').getByRole('note').filter({ hasText: '추정치' })).toContainText('거래 기록');
  await expect(page.locator('[class*="statLabel"]', { hasText: '추정 방문자' }).first().locator('xpath=following-sibling::p[1]')).toHaveText('100');
  await expect(page.locator('[class*="statLabel"]', { hasText: '무료 PDF 버튼 클릭' }).first().locator('xpath=following-sibling::p[2]')).toHaveText('다운로드 완료 아님');
  const umamiCalls = (await mockState()).umamiCalls as { path: string; params: Record<string, string>; authorized: boolean }[];
  expect(umamiCalls.every((call) => call.authorized && call.params.timezone === 'Asia/Seoul')).toBe(true);
  expect(Number(umamiCalls[0].params.startAt)).toBe(Date.parse(`${shift(seoulToday, -29)}T00:00:00+09:00`));
  expect(Number(umamiCalls[0].params.endAt)).toBe(Date.parse(`${shift(seoulToday, 1)}T00:00:00+09:00`) - 1);
  for (const table of ['기기 종류', '페이지별', '유입 경로']) await expect(page.getByRole('heading', { name: new RegExp(table) })).toContainText('잠정');
  await expect(page.locator('main')).not.toContainText('명');
  await expect(page.locator('main')).not.toContainText('세션');
  await page.getByRole('group', { name: '기간' }).getByRole('link', { name: '7일' }).click();
  await expect(page).toHaveURL(`${app}/studio/analytics?range=7d`);
  expect(Number(((await mockState()).umamiCalls as { params: Record<string, string> }[]).at(-1)!.params.startAt)).toBe(Date.parse(`${shift(seoulToday, -6)}T00:00:00+09:00`));
  // Outage and empty data: the page explains, Studio keeps working, the summary still renders orders.
  await control({ umamiMode: 'fail' });
  await page.reload();
  await expect(page.locator('main').getByRole('alert')).toContainText('방문 분석 (Umami)');
  await expect(page.locator('main').getByRole('alert')).toContainText('upstream');
  await page.goto('/studio');
  await expect(page.getByRole('heading', { name: '최근 주문' })).toBeVisible();
  await expect(countries.getByRole('alert')).toContainText('upstream');
  await control({ umamiMode: 'empty' });
  await page.goto('/studio/analytics');
  await expect(page.getByText('선택 기간에 집계된 국가가 없습니다.')).toBeVisible();
  await control({ umamiMode: 'ok' });
  expect(JSON.stringify(await mockState())).not.toContain('umami_test_key');

  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/studio');
  await expect(page.getByRole('navigation', { name: '운영 메뉴' })).toHaveCount(0);
  await page.getByText('운영 메뉴', { exact: false }).first().click();
  await page.getByRole('navigation', { name: '운영 메뉴' }).getByRole('link', { name: '다운로드', exact: true }).click();
  await expect(page.getByRole('heading', { name: '다운로드', exact: true, level: 1 })).toBeVisible();
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 360);
  await page.setViewportSize({ width: 1440, height: 900 });
  recorded = await mockState();
  expect(recorded.factors).toEqual([expect.objectContaining({ status: 'verified', approved: true })]);
  // The QR code, key and codes never travel to Supabase's database functions or the audit log.
  expect(JSON.stringify(recorded.rpc) + JSON.stringify(recorded.audit)).not.toContain(secret);

  // 3. Authenticators live in 설정 → 보안, not on the operations summary.
  const security = `${app}/studio/settings/security`;
  const studioNav = page.getByRole('navigation', { name: '운영 메뉴' });
  await page.goto('/studio');
  await expect(page.getByRole('heading', { name: '인증 앱' })).toHaveCount(0);
  await expect(page.locator('article[data-factor-id]')).toHaveCount(0);
  await expect(page.getByRole('link', { name: '예비 인증 앱 추가' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '이름 저장' })).toHaveCount(0);
  await studioNav.getByRole('link', { name: '설정', exact: true }).click();
  await expect(page).toHaveURL(security);
  await expect(page.getByRole('heading', { name: '보안 설정', exact: true, level: 1 })).toBeVisible();
  await expect(studioNav.getByRole('link', { name: '설정', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(studioNav.locator('[aria-current="page"]')).toHaveCount(1);
  await page.goto('/studio/settings');
  await expect(page).toHaveURL(security);
  // A spare factor is offered only while the window is open; after it closes, a started enrolment cannot finish.
  await page.getByRole('link', { name: '예비 인증 앱 추가' }).click();
  await expect(page).toHaveURL(`${app}/studio/mfa?add=1&next=${encodeURIComponent('/studio/settings/security')}`);
  await page.getByLabel('인증 앱 이름').fill('임시 기기');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  const abandoned = (await page.getByTestId('totp-secret').innerText()).trim();
  await control({ grant: { enroll_until: new Date(Date.now() - 1000).toISOString(), revoked: false } });
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp(abandoned));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText('인증 앱 등록 기간이 아닙니다');
  await page.goto('/studio/settings/security');
  await expect(page.locator('article[data-factor-id]')).toHaveCount(1);
  await expect(page.getByRole('link', { name: '예비 인증 앱 추가' })).toHaveCount(0);
  await expect(page.getByText('인증 앱 등록 기간이 열려 있')).toHaveCount(0);
  await page.goto('/studio/mfa?add=1');
  await expect(page).toHaveURL(`${app}/studio`);
  expect((await mockState()).approved).toHaveLength(1);

  // The window reopens: a name already in use is refused; a distinct name enrols the backup.
  await control({ grant: { enroll_until: new Date(Date.now() + 30 * 60_000).toISOString(), revoked: false } });
  await page.goto('/studio/settings/security');
  await page.getByRole('link', { name: '예비 인증 앱 추가' }).click();
  await page.getByLabel('인증 앱 이름').fill('COCONENNE studio 2026-12-11T07:51');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  await expect(page.locator('main').getByRole('alert')).toContainText('이미 다른 인증 앱에 쓰고 있는 이름입니다');
  await page.getByLabel('인증 앱 이름').fill('coconenne studio 2026-12-11T07:53');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  const backup = (await page.getByTestId('totp-secret').innerText()).trim();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp(backup));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await expect(page).toHaveURL(security); // back where the spare was added
  // Window still open but two factors approved: no add link, a note instead. Then the owner closes the window.
  await expect(page.locator('article[data-factor-id]')).toHaveCount(2);
  await expect(page.getByRole('link', { name: '예비 인증 앱 추가' })).toHaveCount(0);
  await expect(page.getByText('이미 최대 2개가 등록되어 있습니다')).toBeVisible();
  await control({ grant: { enroll_until: null, revoked: false } });
  await page.reload();
  await expect(page.getByText('인증 앱 등록 기간이 열려 있')).toHaveCount(0);
  const named = (await mockState()).factors as { id: string; name: string; approved: boolean; status: string }[];
  expect(named.filter((factor) => factor.approved).map((factor) => factor.name).sort())
    .toEqual(['coconenne studio 2026-12-11T07:51', 'coconenne studio 2026-12-11T07:53']);
  expect(named.some((factor) => factor.name === '임시 기기')).toBe(false); // abandoned enrolment cleaned up
  const microsoftId = named.find((factor) => factor.name.endsWith('07:51'))!.id;
  const oracleId = named.find((factor) => factor.name.endsWith('07:53'))!.id;

  // Rename in 설정 → 보안, each form bound to its factor id (not order or time).
  await page.goto('/studio/settings/security');
  const card = (id: string) => page.locator(`article[data-factor-id="${id}"]`);
  await expect(page.locator('article[data-factor-id]')).toHaveCount(2);
  await card(oracleId).getByRole('textbox').fill('아이폰 · Oracle Authenticator');
  await card(oracleId).getByRole('button', { name: '이름 저장' }).click();
  await expect(page).toHaveURL(`${security}?renamed=1`);
  await expect(page.locator('main').getByRole('status')).toContainText('인증 앱 이름을 바꿨습니다');
  await card(microsoftId).getByRole('textbox').fill('아이폰 · oracle authenticator');
  await card(microsoftId).getByRole('button', { name: '이름 저장' }).click();
  await expect(page.locator('main').getByRole('alert').first()).toContainText('이미 다른 인증 앱에 쓰고 있는 이름입니다');
  await card(microsoftId).getByRole('textbox').fill('아이폰 · Microsoft Authenticator');
  await card(microsoftId).getByRole('button', { name: '이름 저장' }).click();
  await expect(card(microsoftId).getByRole('heading')).toHaveText('아이폰 · Microsoft Authenticator');
  await expect(card(oracleId).getByRole('heading')).toHaveText('아이폰 · Oracle Authenticator');
  await page.screenshot({ path: info.outputPath('studio-security-1440.png'), fullPage: true });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.reload();
  await expect(page.getByRole('banner')).toHaveCount(1);
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 360);
  await page.screenshot({ path: info.outputPath('studio-security-360.png'), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/studio');
  await page.screenshot({ path: info.outputPath('studio-summary-1440.png'), fullPage: true });
  const renames = (await mockState()).rpc.filter((call: { name: string }) => call.name === 'studio_factor_rename').map((call: { args: { factor: string } }) => call.args.factor);
  expect(renames).toEqual([oracleId, microsoftId, microsoftId]);
  expect((await mockState()).factors.filter((factor: { approved: boolean }) => factor.approved).map((factor: { id: string; label: string }) => [factor.id, factor.label]).sort())
    .toEqual([[microsoftId, '아이폰 · Microsoft Authenticator'], [oracleId, '아이폰 · Oracle Authenticator']].sort());

  // 4. A session raised to aal2 straight through the Auth API (not through the app) is not an operator session.
  const { context: second, page: other } = await signIn('/library');
  await expect(other).toHaveURL(`${app}/library`);
  const cookies = (await second.cookies()).filter(({ name }) => /^sb-.+-auth-token(\.\d+)?$/.test(name)).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  const session = JSON.parse(Buffer.from(cookies.map(({ value }) => value).join('').replace(/^base64-/, ''), 'base64url').toString());
  const direct = (route: string, body: object) => fetch(`${mock}/auth/v1/factors${route ? `/${route}` : ''}`, { method: 'POST', body: JSON.stringify(body),
    headers: { Authorization: `Bearer ${session.access_token}`, apikey: 'sb_publishable_mock', 'x-test-direct': '1' } }).then((response) => response.json());
  const factorId = recorded.factors[0].id;
  // The attempt counter and its reset are secret-key only: the user's own token cannot record or reset attempts.
  const throttleBefore = (await mockState()).throttle;
  for (const fn of ['studio_mfa_attempt', 'studio_mfa_register']) {
    const response = await fetch(`${mock}/rest/v1/rpc/${fn}`, { method: 'POST', body: JSON.stringify({ p_user: session.user?.id, p_session: 'x', p_factor: factorId }),
      headers: { Authorization: `Bearer ${session.access_token}`, apikey: 'sb_publishable_mock' } });
    expect(response.status, fn).toBe(401);
  }
  expect((await mockState()).throttle).toEqual(throttleBefore);
  const challenge = await direct(`${factorId}/challenge`, {});
  const upgraded = await direct(`${factorId}/verify`, { challenge_id: challenge.id, code: totp(secret) });
  expect(upgraded.access_token).toBeTruthy();
  const raised = `base64-${Buffer.from(JSON.stringify({ ...session, access_token: upgraded.access_token })).toString('base64url')}`;
  await second.clearCookies();
  await second.addCookies([{ ...cookies[0], name: cookies[0].name.replace(/\.\d+$/, ''), value: raised }]);
  await other.goto('/studio/orders');
  await expect(other).toHaveURL(`${app}/studio/mfa?next=%2Fstudio%2Forders`);
  await expect(other.getByLabel('인증 앱의 6자리 코드')).toBeVisible();
  expect((await mockState()).audit.map((row: { kind: string }) => row.kind)).toContain('studio_unregistered_aal2');
  // Directly enrolling another factor with that session works at the provider, but the app never approves it.
  const rogue = await direct('', { factor_type: 'totp', friendly_name: 'rogue' });
  const rogueChallenge = await direct(`${rogue.id}/challenge`, {});
  await direct(`${rogue.id}/verify`, { challenge_id: rogueChallenge.id, code: totp(rogue.totp.secret) });
  await other.reload();
  await expect(other.locator('main').getByRole('alert')).toContainText('승인하지 않은 인증 요소가 1개');

  // 5. Lockout: five code attempts per 15 minutes per operator, then even the right code is refused.
  const otherCode = other.getByLabel('인증 앱의 6자리 코드');
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    await otherCode.fill(wrong(totp(secret)));
    await other.getByRole('button', { name: '확인', exact: true }).click();
    await expect(other.locator('main').getByRole('alert').filter({ hasText: '코드가' })).toContainText(`남은 시도 ${5 - attempt}회`);
  }
  await otherCode.fill(totp(secret));
  await other.getByRole('button', { name: '확인', exact: true }).click();
  await expect(other.locator('main').getByRole('alert').filter({ hasText: '시도 횟수' })).toContainText('확인 시도 횟수를 넘었습니다');
  await other.goto('/studio/mfa');
  await expect(other.locator('main').getByRole('alert').first()).toContainText('확인 시도 횟수를 넘었습니다');
  await expect(other.getByLabel('인증 앱의 6자리 코드')).toHaveCount(0);
  await other.screenshot({ path: info.outputPath('studio-mfa-locked-1440.png'), fullPage: true });
  await other.setViewportSize({ width: 360, height: 740 });
  await expect(other.locator('html')).toHaveJSProperty('scrollWidth', 360);
  await expect(other.locator('header')).toHaveCount(1);
  await expectMfaFrame(other, 'locked 360');
  await other.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await other.screenshot({ path: info.outputPath('studio-mfa-locked-360.png'), fullPage: true });
  expect((await mockState()).registered).toHaveLength(1);
  // After the window passes the operator can verify again.
  await control({ ageThrottle: true });
  // Choosing a factor by its label submits that factor's id: the Microsoft app's code does not
  // verify the Oracle factor, the Oracle app's code does, and the session is registered with it.
  await other.setViewportSize({ width: 1440, height: 900 });
  await other.goto('/studio/mfa?next=%2Fstudio%2Fproducts');
  const choices = other.getByRole('radiogroup', { name: '사용할 인증 앱' });
  await expect(choices.getByRole('radio')).toHaveCount(2);
  await expect(choices.getByRole('radio', { name: '아이폰 · Microsoft Authenticator' })).toHaveValue(microsoftId);
  await expect(choices.getByRole('radio', { name: '아이폰 · Oracle Authenticator' })).toHaveValue(oracleId);
  await choices.getByRole('radio', { name: '아이폰 · Oracle Authenticator' }).check();
  await expectMfaFrame(other, 'challenge with two factors');
  await other.screenshot({ path: info.outputPath('studio-mfa-choose-1440.png'), fullPage: true });
  await other.getByLabel('인증 앱의 6자리 코드').fill(totp(secret));
  await other.getByRole('button', { name: '확인', exact: true }).click();
  await expect(other.locator('main').getByRole('alert').filter({ hasText: '코드가' })).toContainText('코드가 맞지 않거나');
  await expectMfaFrame(other, 'challenge error');
  await other.setViewportSize({ width: 360, height: 740 });
  await expectMfaFrame(other, 'challenge 360');
  await other.screenshot({ path: info.outputPath('studio-mfa-choose-360.png'), fullPage: true });
  await other.setViewportSize({ width: 1440, height: 900 });
  await choices.getByRole('radio', { name: '아이폰 · Oracle Authenticator' }).check();
  await other.getByLabel('인증 앱의 6자리 코드').fill(totp(backup));
  await other.getByRole('button', { name: '확인', exact: true }).click();
  await expect(other).toHaveURL(`${app}/studio/products`);
  const registered = (await mockState()).registered as { factor: string }[];
  expect(registered.at(-1)?.factor).toBe(oracleId);

  // 6. Replacing an authenticator (migration 6) in 설정 → 보안: keep the Microsoft app (page's session), replace Oracle.
  const kinds = async () => (await mockState()).audit.map((row: { kind: string }) => row.kind) as string[];
  const replaceForm = (id: string) => card(id).locator('details').filter({ hasText: '이 인증 앱 교체' });
  await page.goto('/studio/settings/security');
  await expect(page.getByRole('heading', { name: '휴대폰 앱에서 지우면?' })).toBeVisible(); // deleting in the phone app does not unregister
  await replaceForm(oracleId).locator('summary').click();
  await expect(replaceForm(oracleId).getByLabel('유지할 인증 앱(아이폰 · Microsoft Authenticator)의 6자리 코드')).toBeVisible();
  // A wrong code for the kept app: nothing starts, the form reopens on the same factor.
  await replaceForm(oracleId).getByRole('textbox').fill(wrong(totp(secret)));
  await replaceForm(oracleId).getByRole('button', { name: '확인하고 교체 시작' }).click();
  await expect(page).toHaveURL(`${security}?error=CN_MFA_CODE_WRONG&replace=${oracleId}`);
  await expect(page.locator('main').getByRole('alert').first()).toContainText('유지할 인증 앱의 현재 코드');
  expect((await mockState()).replacement).toBeNull();
  // The provider removal fails after the approval is revoked: Oracle no longer opens the studio; Microsoft still does.
  await control({ unenrollFail: true });
  await replaceForm(oracleId).getByRole('textbox').fill(totp(secret));
  await replaceForm(oracleId).getByRole('button', { name: '확인하고 교체 시작' }).click();
  await expect(page).toHaveURL(`${security}?error=CN_REPLACE_UNENROLL_FAILED`);
  const panel = page.getByRole('region', { name: '인증 앱 교체 진행 중' });
  await expect(panel).toContainText('인증 서버에서 아직 제거하지 못했습니다');
  let mock6 = await mockState();
  expect(mock6.replacement).toMatchObject({ stage: 'revoked', retained: microsoftId, target: oracleId });
  expect(mock6.approved).toEqual([microsoftId]);
  expect(mock6.factors.map((factor: { id: string }) => factor.id)).toContain(oracleId);
  await other.goto('/studio/products');
  await expect(other).toHaveURL(`${app}/studio/mfa?next=%2Fstudio%2Fproducts`); // the Oracle session lost operator access
  await page.goto('/studio');
  await expect(page.getByRole('heading', { name: '요약', exact: true, level: 1 })).toBeVisible(); // the kept app stays usable
  // A revoked-but-not-removed step does not expire (the old factor must not linger silently).
  await control({ ageReplacement: true });
  await page.goto('/studio/settings/security');
  await expect(panel.getByRole('button', { name: '제거 다시 시도' })).toBeVisible();
  // Two simultaneous retries from two tabs of the same session: one removal, both end at 'removed'.
  await control({ unenrollFail: false });
  const tab = await first.newPage();
  await tab.goto('/studio/settings/security');
  await Promise.all([page, tab].map((each) => each.getByRole('region', { name: '인증 앱 교체 진행 중' }).getByRole('button', { name: '제거 다시 시도' }).click()));
  await Promise.all([page, tab].map((each) => expect(each).toHaveURL(/\/studio\/settings\/security(\?error=CN_REPLACE_(EXPIRED|NOT_FOUND))?$/)));
  // Both tabs were on this address before the click, so the address alone does not show that the removal finished.
  await expect.poll(async () => (await mockState()).factors.map((factor: { id: string }) => factor.id)).not.toContain(oracleId);
  await tab.close();
  // The row was aged above: once removed it is past its deadline, so it expires and no enrolment is offered.
  await page.goto('/studio/settings/security');
  await expect(panel).toHaveCount(0);
  expect(await kinds()).toContain('studio_mfa_replacement_expired');
  expect((await kinds()).filter((kind) => kind === 'studio_mfa_factor_unenrolled')).toHaveLength(1);
  await page.goto('/studio/mfa?add=1');
  await expect(page).toHaveURL(`${app}/studio`); // window closed and no replacement: no enrolment
  // A fresh replacement path: reopen briefly to add a second factor, then replace it end to end.
  await control({ grant: { enroll_until: new Date(Date.now() + 10 * 60_000).toISOString(), revoked: false } });
  await page.goto('/studio/mfa?add=1&next=%2Fstudio%2Fsettings%2Fsecurity');
  await page.getByLabel('인증 앱 이름').fill('태블릿 · 임시');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  const tablet = (await page.getByTestId('totp-secret').innerText()).trim();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp(tablet));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await expect(page).toHaveURL(security);
  await control({ grant: { enroll_until: null, revoked: false } }); // owner closes the window again
  const tabletId = ((await mockState()).factors as { id: string; name: string }[]).find((factor) => factor.name === '태블릿 · 임시')!.id;
  // page's session is now upgraded with the tablet factor; it verifies with the kept Microsoft code and is re-bound to it.
  await page.goto('/studio/settings/security');
  await replaceForm(tabletId).locator('summary').click();
  await replaceForm(tabletId).getByRole('textbox').fill(totp(secret));
  await replaceForm(tabletId).getByRole('button', { name: '확인하고 교체 시작' }).click();
  await expect(page).toHaveURL(security);
  await expect(panel.getByRole('link', { name: '새 인증 앱 등록하기' })).toBeVisible();
  // Single use, this session only. (The Oracle session was downgraded when Oracle was removed, then signed out
  // when the tablet was verified: Supabase ends a user's aal1 sessions on verify.) A new sign-in sees the step but cannot enrol.
  expect((await other.goto('/studio'))?.url()).toContain('/login');
  const { context: third, page: thirdPage } = await signIn('/studio/settings/security');
  await expect(thirdPage).toHaveURL(/\/studio\/mfa\?next=/);
  await expect(thirdPage.getByRole('radiogroup', { name: '사용할 인증 앱' })).toHaveCount(0); // only the kept app is approved now
  await thirdPage.getByLabel('인증 앱의 6자리 코드').fill(totp(secret));
  await thirdPage.getByRole('button', { name: '확인', exact: true }).click();
  await expect(thirdPage).toHaveURL(security);
  await expect(thirdPage.getByRole('region', { name: '인증 앱 교체 진행 중' })).toContainText('교체를 시작한 로그인 세션에서만');
  await expect(thirdPage.getByRole('link', { name: '새 인증 앱 등록하기' })).toHaveCount(0);
  await thirdPage.goto('/studio/mfa?add=1');
  await expect(thirdPage).toHaveURL(`${app}/studio`);
  await panel.getByRole('link', { name: '새 인증 앱 등록하기' }).click();
  await expect(page.getByText('교체할 새 인증 앱을 등록합니다. 한 개만 등록할 수 있습니다.')).toBeVisible();
  await page.getByLabel('인증 앱 이름').fill('새 아이폰 · Oracle Authenticator');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  const replacementSecret = (await page.getByTestId('totp-secret').innerText()).trim();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp(replacementSecret));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await expect(page).toHaveURL(security);
  await expect(panel).toHaveCount(0);
  mock6 = await mockState();
  expect(mock6.replacement).toBeNull();
  expect(mock6.approved).toHaveLength(2);
  expect(mock6.approved).toContain(microsoftId);
  expect(mock6.factors.map((factor: { id: string }) => factor.id)).not.toContain(tabletId);
  await page.goto('/studio/mfa?add=1');
  await expect(page).toHaveURL(`${app}/studio`); // the authorization was single use
  // Cancel after a failed removal: the approval stays revoked; the leftover is removed from 설정 → 보안.
  const newId = mock6.approved.find((id: string) => id !== microsoftId) as string;
  await control({ unenrollFail: true });
  await page.goto('/studio/settings/security');
  await replaceForm(newId).locator('summary').click();
  await replaceForm(newId).getByRole('textbox').fill(totp(secret));
  await replaceForm(newId).getByRole('button', { name: '확인하고 교체 시작' }).click();
  await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: '교체 취소' }).click();
  await expect(panel).toHaveCount(0);
  const leftovers = page.getByRole('region', { name: '승인 해제됐지만 인증 서버에 남은 인증 앱' });
  await expect(leftovers).toContainText('새 아이폰 · Oracle Authenticator');
  expect((await mockState()).approved).toEqual([microsoftId]); // never re-approved by cancelling
  await control({ unenrollFail: false });
  await leftovers.getByRole('button', { name: '인증 서버에서 제거' }).click();
  await expect(leftovers).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '보안 설정', exact: true, level: 1 })).toBeVisible();
  await expect(page.locator('details').filter({ hasText: '이 인증 앱 교체' })).toHaveCount(0); // the last factor is never offered for replacement
  const sequence = (await kinds()).filter((kind) => kind.startsWith('studio_mfa_replacement') || kind === 'studio_mfa_factor_revoked' || kind === 'studio_mfa_factor_unenrolled');
  expect(sequence).toEqual(['studio_mfa_replacement_started', 'studio_mfa_factor_revoked', 'studio_mfa_factor_unenrolled', 'studio_mfa_replacement_expired',
    'studio_mfa_replacement_started', 'studio_mfa_factor_revoked', 'studio_mfa_factor_unenrolled', 'studio_mfa_replacement_completed',
    'studio_mfa_replacement_started', 'studio_mfa_factor_revoked', 'studio_mfa_replacement_cancelled', 'studio_mfa_factor_unenrolled']);
  const replacementDetails = (await mockState()).audit.filter((row: { kind: string }) => row.kind.includes('replacement') || row.kind.endsWith('revoked') || row.kind.endsWith('unenrolled'));
  for (const row of replacementDetails) expect(Object.keys(row.detail).every((key) => ['replacement', 'retained', 'target', 'factor', 'replaced', 'stage'].includes(key))).toBe(true);
  expect(JSON.stringify((await mockState()).audit)).not.toContain(replacementSecret);

  // 6. Revoking the grant ends studio access for every session at once: 403.
  await control({ grant: { enroll_until: null, revoked: true } });
  expect((await page.goto('/studio'))?.status()).toBe(403);
  expect((await page.goto('/studio/settings/security'))?.status()).toBe(403);
  expect((await thirdPage.goto('/studio/mfa'))?.status()).toBe(403);
  await first.close();
  await second.close();
  await third.close();
  await control({ resetMfa: true });
});

test('DL-01: paid PDF larger than 4.5 MB goes browser -> signed Storage URL, never through the app (local mock)', async ({ browser }) => {
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  await control({ provider: 'google', resetMfa: true, withOrder: true, consent: false, rpc: [], storage: [], downloadSaves: [], saveFail: false });
  const context = await browser.newContext({ baseURL: app });
  const page = await context.newPage();
  const appBodies: number[] = [];
  page.on('response', async (response) => {
    if (response.url().startsWith(`${app}/api/downloads`)) appBodies.push(await response.body().then((body) => body.length, () => 0));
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
  // The label names the notice, not its id; the exact version is in the markup and is what the request sends.
  await expect(page.locator('[data-customer-notice="download"] [data-notice-version="mock-download-v1"]')).toHaveText('2026년 12월 12일부터 적용');
  await page.getByRole('checkbox', { name: '위 다운로드 안내를 확인했습니다.' }).check();
  await page.getByRole('button', { name: '교재 파일 받기' }).click();
  await expect(page.locator('main').getByRole('status')).toContainText('전체 파일을 수신했습니다', { timeout: 15_000 });
  const state = await (await fetch(`${mock}/__state`)).json();
  // The header's per-page grant lookup (studio_access, display only) and the closed-account check at sign-in
  // (account_closure_state, migration 19) are not part of the download flow, nor is the footer's hosting name (site_public, migration 24).
  const calls = state.rpc.filter((call: { name: string }) => !['studio_access', 'account_closure_state', 'site_public'].includes(call.name));
  expect(calls.map((call: { name: string }) => call.name)).toEqual(['issue_download', 'begin_download', 'finish_download']);
  expect(calls[0].args.p_consent_document).toBe('mock-download-v1');
  expect(calls[2].args.p_bytes).toBe(6 * 1024 * 1024);
  expect(state.storage).toEqual([{ signed: true, expiresIn: 60 }, { served: true, origin: app }]);
  expect(appBodies.length).toBe(3);
  for (const size of appBodies) expect(size).toBeLessThan(2048);
  const pdf = page.waitForEvent('download', { timeout: 10_000 });
  await page.getByRole('button', { name: 'PDF 저장' }).click();
  const saved = await pdf;
  expect(saved.suggestedFilename()).toBe('coconenne-CN-261211-TEST0001.pdf');
  expect((await import('node:fs')).statSync((await saved.path())!).size).toBe(6 * 1024 * 1024);
  // DEC-082: each 'PDF 저장' click is reported once for the verified attempt (client reported; never a new attempt).
  const rpcCalls = async () => (await (await fetch(`${mock}/__state`)).json()).rpc.filter((call: { name: string }) => !['studio_access', 'account_closure_state'].includes(call.name));
  const saves = async () => (await rpcCalls()).filter((call: { name: string }) => call.name === 'record_download_save');
  await expect.poll(async () => (await saves()).length).toBe(1);
  const again = page.waitForEvent('download', { timeout: 10_000 });
  await page.getByRole('button', { name: 'PDF 저장' }).click();
  await again;
  await expect.poll(async () => (await saves()).length).toBe(2);
  const [one, two] = await saves();
  expect(one.args.p_attempt).toBe('7f1e2d3c-4b5a-4968-8776-655443322110');
  expect(one.args.p_event).toMatch(/^[0-9a-f-]{36}$/);
  expect(two.args.p_event).not.toBe(one.args.p_event); // separate clicks are separate events
  expect(Object.keys(one.args).sort()).toEqual(['p_attempt', 'p_event']); // nothing else is sent
  expect((await rpcCalls()).filter((call: { name: string }) => !['record_download_save', 'site_public'].includes(call.name)).map((call: { name: string }) => call.name))
    .toEqual(['issue_download', 'begin_download', 'finish_download']); // no new attempt
  expect((await (await fetch(`${mock}/__state`)).json()).downloadSaves).toHaveLength(2);
  // A failing report: the PDF is still saved, the same click id is retried once, and nothing breaks on the page.
  const errors: string[] = [];
  await watchPageErrors(page, errors);
  await control({ saveFail: true });
  const third = page.waitForEvent('download', { timeout: 10_000 });
  await page.getByRole('button', { name: 'PDF 저장' }).click();
  expect((await third).suggestedFilename()).toBe('coconenne-CN-261211-TEST0001.pdf');
  await expect.poll(async () => (await saves()).length).toBe(4);
  const [, , retryA, retryB] = await saves();
  expect(retryA.args.p_event).toBe(retryB.args.p_event); // a retry, not a new click
  expect(errors).toEqual([]);
  await expect(page.locator('main').getByRole('status')).toContainText('전체 파일을 수신했습니다');
  await control({ saveFail: false });
  await context.close();
});

test('CAT-01: sale state follows Supabase; the free workbook downloads straight from storage (local mock)', async ({ browser }) => {
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const page = await browser.newPage({ baseURL: app });
  try {
    await control({ products: [], consent: false });
    await page.goto('/free-workbook');
    const links = page.getByRole('link', { name: '무료 워크북 PDF 받기 (20.1 MB)' });
    // Near the top and again after the previews; both go straight to storage: the PDF never passes through the app.
    await expect(links).toHaveCount(2);
    for (const link of await links.all()) await expect(link).toHaveAttribute('href', `${mock}/free/test-free-workbook.pdf`);
    await expect(page.locator('main')).not.toContainText('저장소');
    await expectPreviews(page, 6, 83);
    await page.screenshot({ path: test.info().outputPath('free-workbook-ready-1440.png'), fullPage: true });
    await expect(page.getByRole('heading', { name: '배포 준비 중' })).toHaveCount(0);
    await expect(page.locator('footer')).toContainText('월간 교재 12권 판매 준비 중 · 무료 교정 워크북 배포 중');

    // TEST ONLY: a synthetic published row with a placeholder price of 1 KRW.
    await control({ products: [{ slug: 'bimoji-monthly-02', price_krw: 1 }] });
    await page.goto('/books/bimoji-monthly-02');
    await expect(page.getByText('구매 안내가 확정되지 않아 아직 주문을 받지 않습니다.')).toBeVisible();
    await expect(page.getByRole('button', { name: /주문/ })).toHaveCount(0);
    // Published with a price but not orderable (no purchase notice): not counted, no price shown as on sale.
    await expect(page.locator('footer')).toContainText('월간 교재 12권 판매 준비 중');
    await page.goto('/books');
    await expect(page.getByRole('link', { name: /^2월호/ })).toContainText('판매 준비 중');
    await expect(page.getByRole('link', { name: /^3월호/ })).toContainText('판매 준비 중');
    await page.goto('/books/bimoji-monthly-03');
    await expect(page.getByText('가격이 정해지지 않아 아직 주문을 받지 않습니다.')).toBeVisible();
  } finally {
    await control({ products: [], consent: false });
    await page.close();
  }
});


test('UI-02: preview viewer fits whole pages, thumbnails select, arrow keys stop at the ends (desktop, short desktop, mobile)', async ({ page }, info) => {
  const errors: string[] = [];
  await watchPageErrors(page, errors);
  const dialog = page.getByRole('dialog');
  const indicator = dialog.locator('p[aria-live]');
  const selected = dialog.locator('[aria-current="page"]');
  // next/image URLs carry the file as ?url=…; compare the preview file itself.
  const file = (image: import('@playwright/test').Locator) => image.evaluate((img: HTMLImageElement) => decodeURIComponent(img.src).match(/previews\/[^&]+\.jpg/)![0]);
  const stage = dialog.locator('[data-viewer-stage] img');
  for (const [name, viewport, path, count] of [
    ['desktop', { width: 1440, height: 900 }, '/books/bimoji-monthly-12', 4],
    ['short', { width: 1280, height: 600 }, '/free-workbook', 6],
    ['mobile', { width: 360, height: 740 }, '/free-workbook', 6],
  ] as const) {
    await page.setViewportSize(viewport);
    await page.goto(path);
    const opener = page.locator('main').getByRole('link', { name: /크게 보기/ }).first();
    await opener.click();
    await expect(dialog).toBeVisible();
    await expect(indicator).toContainText(`미리 보기 1/${count}`);
    await expect(selected).toHaveCount(1);
    await expect(selected).toHaveAccessibleName(/^\d+쪽 · /);
    await expect(dialog.getByRole('button', { name: /^\d+쪽 · / })).toHaveCount(count);
    await expect(dialog.getByRole('button', { name: /다음 쪽|이전 쪽/ })).toHaveCount(0);
    await expectWholePage(page);
    await page.screenshot({ path: info.outputPath(`viewer-${name}.png`) });

    // First page: Left does not wrap to the last page.
    await page.keyboard.press('ArrowLeft');
    await expect(indicator).toContainText(`미리 보기 1/${count}`);
    await page.keyboard.press('ArrowRight');
    await expect(indicator).toContainText(`미리 보기 2/${count}`);
    expect(await file(stage)).toBe(await file(dialog.getByRole('button', { name: /^\d+쪽 · / }).nth(1).locator('img')));

    // Thumbnail click selects that page; the last thumbnail stays in view and Right stops there.
    const thumbs = dialog.getByRole('button', { name: /^\d+쪽 · / });
    await thumbs.nth(count - 1).click();
    await expect(indicator).toContainText(`미리 보기 ${count}/${count}`);
    expect(await file(stage)).toBe(await file(thumbs.nth(count - 1).locator('img')));
    await expect(thumbs.nth(count - 1)).toHaveAttribute('aria-current', 'page');
    await expect(thumbs.nth(count - 1)).toBeInViewport();
    await expectWholePage(page);
    await page.keyboard.press('ArrowRight');
    await expect(indicator).toContainText(`미리 보기 ${count}/${count}`);
    await page.keyboard.press('ArrowLeft');
    await expect(indicator).toContainText(`미리 보기 ${count - 1}/${count}`);
    await expect(thumbs.nth(count - 2)).toHaveAttribute('aria-current', 'page');
    await expect(thumbs.nth(count - 2)).toBeInViewport();

    // Zoom makes small text readable by scrolling; a page change returns to the whole page.
    await dialog.getByRole('button', { name: '확대해서 읽기' }).click();
    const zoomed = await dialog.locator('[data-viewer-stage]').evaluate((stage) => ({ scrolls: stage.scrollHeight > stage.clientHeight + 1, width: stage.querySelector('img')!.getBoundingClientRect().width }));
    expect(zoomed.scrolls).toBe(true);
    expect(zoomed.width).toBeGreaterThanOrEqual(900);
    await expect.poll(() => stage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    if (name === 'desktop') await page.screenshot({ path: info.outputPath('viewer-zoomed.png') });
    await expect(dialog.getByRole('button', { name: '전체 쪽 보기' })).toHaveAttribute('aria-pressed', 'true');
    await dialog.getByRole('button', { name: '전체 쪽 보기' }).click();
    await expectWholePage(page);
    await dialog.getByRole('button', { name: '확대해서 읽기' }).click();
    await page.keyboard.press('ArrowLeft');
    await expect(indicator).toContainText(`미리 보기 ${count - 2}/${count}`);
    await expect(dialog.getByRole('button', { name: '확대해서 읽기' })).toHaveAttribute('aria-pressed', 'false');
    await expectWholePage(page);

    // Keys typed into a form field are not taken by the viewer.
    await dialog.evaluate((root) => { const field = document.createElement('input'); field.id = 'probe'; root.append(field); field.focus(); });
    await page.keyboard.press('ArrowLeft');
    await expect(indicator).toContainText(`미리 보기 ${count - 2}/${count}`);
    await dialog.evaluate(() => document.getElementById('probe')!.remove());

    // Escape closes and returns focus to the link that opened the viewer; arrows then do nothing.
    await selected.focus();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    // Safari gives a clicked link no focus; the click focuses <main> around it, and focus returns there.
    await expect(isWebKit(page) ? page.locator('main') : opener).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(dialog).toHaveCount(0);
    // Opened from the keyboard, focus returns to the link in every browser.
    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(indicator).toContainText(`미리 보기 1/${count}`);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  }
  expect(errors).toEqual([]);
});

test('UI-04: footer stays at the bottom of short pages and follows long ones, without overlap (desktop, short, mobile)', async ({ page }) => {
  const seen = { short: 0, long: 0 };
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1280, height: 600 }, { width: 360, height: 740 }, { width: 360, height: 568 }]) {
    await page.setViewportSize(viewport);
    for (const path of ['/', '/login', '/fonts/fumiune', '/books/bimoji-monthly-12', '/free-workbook']) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      const short = await expectPageFrame(page, `${path} at ${viewport.width}×${viewport.height}`);
      seen[short ? 'short' : 'long']++;
    }
  }
  // Both cases were exercised: /login and /fonts/fumiune are short at most sizes, the catalog pages are long.
  expect(seen.short).toBeGreaterThan(0);
  expect(seen.long).toBeGreaterThan(0);
});

test('UI-05: one palette and one header on every public route; current route, hover and focus stay distinct (local mock)', async ({ browser }, info) => {
  const app = 'http://127.0.0.1:3277';
  const context = await browser.newContext({ baseURL: app });
  const page = await context.newPage();
  // Route → the nav link (or 로그인) that should be current, and its aria-current value.
  const routes: Array<[string, string | null, string | null]> = [
    ['/', null, null],
    ['/apps/mellow', 'Mellow', 'page'],
    ['/projects', '프로젝트', 'page'],
    ['/about', '소개', 'page'],
    ['/free-workbook', '교재와 다이어리', 'true'],
    ['/books', '교재와 다이어리', 'page'],
    ['/books/bimoji-monthly-12', '교재와 다이어리', 'true'],
    ['/diaries', '교재와 다이어리', 'true'],
    ['/fonts/fumiune', '프로젝트', 'true'],
    ['/login?next=%2Flibrary', '로그인', 'page'],
  ];
  const headerOf = () => page.evaluate(() => {
    const css = (element: Element | null) => getComputedStyle(element!);
    const header = document.querySelector('header')!, inner = header.firstElementChild!, brand = header.querySelector('a[href="/"]')!;
    const box = (element: Element) => { const r = element.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; };
    const library = [...header.querySelectorAll('nav a')].find((a) => a.getAttribute('href') === '/library')!;
    return {
      page: [css(document.body).backgroundColor, css(document.body).color, css(document.documentElement).backgroundColor],
      header: [Math.round(header.getBoundingClientRect().height), css(header).borderBottom, css(header).backgroundColor],
      container: box(inner), brand: [css(brand).fontSize, css(brand).fontFamily, box(brand)[0]],
      nav: [...header.querySelectorAll('nav a')].map((a) => `${css(a).fontSize} ${css(a).fontWeight}`),
      navGap: css(header.querySelector('nav ul')).columnGap,
      library: [css(library).borderBottomWidth === '0px' || css(library).borderBottomColor === 'rgba(0, 0, 0, 0)', css(library).textDecorationLine, css(library).boxShadow],
      current: [...header.querySelectorAll('[aria-current]:not([hreflang])')].map((a) => `${a.textContent?.replace('↗', '').trim()}=${a.getAttribute('aria-current')}`),
      footer: [css(document.querySelector('footer')).borderTopColor, box(document.querySelector('footer')!)],
    };
  });
  for (const viewport of [{ width: 1440, height: 900 }, { width: 360, height: 740 }]) {
    await page.setViewportSize(viewport);
    let reference: Awaited<ReturnType<typeof headerOf>> | undefined;
    for (const [path, label, value] of routes) {
      await page.goto(path);
      const header = await headerOf();
      expect(header.page, path).toEqual(['rgb(250, 249, 245)', 'rgb(36, 39, 31)', 'rgb(250, 249, 245)']);
      expect(header.header[1], path).toBe('1px solid rgb(222, 222, 211)');
      // 내 서재 has no permanent underline or border; only the current route gets the bar.
      expect(header.library, path).toEqual([true, 'none', 'none']);
      expect(header.current, path).toEqual(label ? [`${label}=${value}`] : []);
      const { current, ...shared } = header;
      if (!reference) reference = header;
      else { const { current: _c, ...expected } = reference; expect(shared, `${path} matches / at ${viewport.width}`).toEqual(expected); }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path).toBe(true);
      if (path === '/') {
        // Homepage content lines up with the header container.
        const [contentLeft, brandLeft] = await page.evaluate(() => [document.querySelector('main h1')!.getBoundingClientRect().left, document.querySelector('header a[href="/"]')!.getBoundingClientRect().left].map(Math.round));
        expect(Math.abs(contentLeft - brandLeft)).toBeLessThanOrEqual(1);
      }
      await page.screenshot({ path: info.outputPath(`route${path.replace(/[/?=%]+/g, '-')}-${viewport.width}.png`) });
    }
  }

  // Desktop states on an issue page: current (green with a bar), hover (green, no bar), keyboard focus (outline ring).
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/books/bimoji-monthly-12');
  const nav = page.getByRole('navigation', { name: '주 메뉴' });
  const style = (name: string) => nav.getByRole('link', { name }).evaluate((a) => { const c = getComputedStyle(a); return { color: c.color, bar: c.borderBottomWidth !== '0px' && c.borderBottomColor !== 'rgba(0, 0, 0, 0)', line: c.textDecorationLine, outline: c.outlineStyle }; });
  expect(await style('교재와 다이어리')).toMatchObject({ color: 'rgb(56, 90, 42)', line: 'none', outline: 'none', bar: true });
  await nav.getByRole('link', { name: '프로젝트' }).hover();
  await expect.poll(() => style('프로젝트')).toMatchObject({ color: 'rgb(56, 90, 42)', line: 'none', bar: false, outline: 'none' });
  await page.mouse.move(0, 400);
  await page.locator('body').click({ position: { x: 5, y: 400 } });
  await pressTab(page);
  let guard = 0;
  while (!(await page.evaluate(() => document.activeElement?.textContent?.trim() === '프로젝트')) && guard++ < 10) await pressTab(page);
  expect(await style('프로젝트')).toMatchObject({ outline: 'solid', bar: false, line: 'none' });
  await page.screenshot({ path: info.outputPath('states-focus-1440.png'), clip: { x: 700, y: 0, width: 740, height: 80 } });
  // Focus on the current link shows both: the ring for focus, the bar for the route.
  await pressTab(page);
  expect(await style('교재와 다이어리')).toMatchObject({ outline: 'solid', bar: true });

  // Phone: the open menu shows the current route in green; 로그인 is current on /login only.
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/books/bimoji-monthly-12');
  await page.getByRole('button', { name: '메뉴', exact: true }).click();
  expect(await style('교재와 다이어리')).toMatchObject({ color: 'rgb(56, 90, 42)' });
  await page.screenshot({ path: info.outputPath('menu-open-360.png') });
  await context.close();
});

test('LOGIN-01: login block layout, Google button specs, keyboard OAuth start with return target, pending and errors (local mock)', async ({ browser }, info) => {
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  await control({ provider: 'google', resetMfa: true, withOrder: false, consent: false, authorize: [], exchanges: [], logouts: [], rpc: [], storage: [] });
  const context = await browser.newContext({ baseURL: app });
  const page = await context.newPage();
  const target = '/books/bimoji-monthly-12';
  const block = page.locator('section[aria-labelledby="login-title"]');
  const button = block.getByRole('button', { name: 'Google로 계속하기' });

  for (const viewport of [{ width: 1440, height: 900 }, { width: 1280, height: 600 }, { width: 360, height: 740 }, { width: 360, height: 568 }]) {
    await page.setViewportSize(viewport);
    await page.goto(`/login?next=${encodeURIComponent(target)}`);
    await page.evaluate(() => document.fonts.ready);
    await expect(block.getByText('MY LIBRARY', { exact: true })).toBeVisible();
    await expect(block.getByRole('heading', { name: '내 서재로 들어가기', level: 1 })).toBeVisible();
    await expect(block).toContainText('Google 계정으로 로그인하고 구매한 교재와 이용 내역을 확인하세요.');
    await expect(block).toContainText('처음 이용하시면 계정이 함께 만들어집니다.');
    // PRIV-01 disclosure: what the app uses and what it never receives; no consent wording, no "nothing collected" claim.
    const notice = block.locator('p', { hasText: '이름과 이메일 주소를 로그인 확인과 내 서재 서비스에 사용합니다' });
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('Google 비밀번호는 coconenne에 전달되지 않습니다.');
    expect(await block.innerText()).not.toMatch(/동의|수집하지 않|개인정보를 저장하지/);
    await expect(block.getByRole('link', { name: /무료 워크북 먼저 둘러보기/ })).toHaveAttribute('href', '/free-workbook');
    await expect(block.locator('input[name="next"]')).toHaveValue(target);
    const layout = await block.evaluate((node) => {
      const box = node.getBoundingClientRect(), main = document.querySelector('main')!.getBoundingClientRect();
      const style = getComputedStyle(node), heading = getComputedStyle(node.querySelector('h1')!);
      const buttonBox = node.querySelector('button')!.getBoundingClientRect();
      return { width: box.width, center: box.left + box.width / 2, mainCenter: main.left + main.width / 2, border: style.borderTopWidth, shadow: style.boxShadow,
        headingSize: parseFloat(heading.fontSize), headingWeight: heading.fontWeight, buttonWidth: buttonBox.width, contentWidth: node.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
        top: box.top - main.top, bottom: main.bottom - box.bottom };
    });
    expect(layout.width).toBeLessThanOrEqual(400);
    expect(Math.abs(layout.center - layout.mainCenter)).toBeLessThanOrEqual(1);
    expect(layout).toMatchObject({ border: '0px', shadow: 'none', headingWeight: '600' });
    expect(layout.headingSize).toBeGreaterThanOrEqual(28);
    expect(layout.headingSize).toBeLessThanOrEqual(32);
    expect(Math.abs(layout.buttonWidth - layout.contentWidth)).toBeLessThanOrEqual(1); // full width
    expect(layout.top).toBeGreaterThan(0);
    expect(layout.bottom).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
    await expectPageFrame(page, `login at ${viewport.width}×${viewport.height}`);
    // Content is centred: each text element is centred in the block, and the free-workbook link sits in the middle.
    const alignment = await block.evaluate((node) => {
      const center = (element: Element) => { const box = element.getBoundingClientRect(); return box.left + box.width / 2; };
      const blockCenter = center(node);
      const lines = (element: Element) => {
        const range = document.createRange(); range.selectNodeContents(element);
        const rows = new Map<number, number>();
        for (const rect of range.getClientRects()) rows.set(Math.round(rect.top), (rows.get(Math.round(rect.top)) ?? 0) + rect.width);
        return [...rows.values()];
      };
      const text = [...node.querySelectorAll('p, h1')].filter((element) => !element.matches('[role="status"]'));
      return {
        aligns: text.map((element) => getComputedStyle(element).textAlign),
        linkOffset: Math.abs(center(node.querySelector('a[href="/free-workbook"]')!) - blockCenter),
        ledeLines: lines(node.querySelector('h1 + p')!),
        buttonGroupOffset: (() => { const button = node.querySelector('button')!, logo = button.querySelector('img')!.getBoundingClientRect(), label = button.querySelector('span')!.getBoundingClientRect(); return Math.abs((logo.left + label.right) / 2 - center(button)); })(),
      };
    });
    expect(new Set(alignment.aligns)).toEqual(new Set(['center']));
    expect(alignment.linkOffset).toBeLessThanOrEqual(1);
    expect(alignment.buttonGroupOffset).toBeLessThanOrEqual(1);
    // Balanced description: two lines of similar length (no hard break), at every size checked.
    expect(alignment.ledeLines).toHaveLength(2);
    expect(Math.min(...alignment.ledeLines) / Math.max(...alignment.ledeLines)).toBeGreaterThan(0.75);
    await page.screenshot({ path: info.outputPath(`login-${viewport.width}x${viewport.height}.png`), fullPage: true });
  }

  // Google Light button as specified by Google's branding guidelines.
  const spec = await button.evaluate((node) => {
    const style = getComputedStyle(node), logo = node.querySelector('img')!, text = node.querySelector('span')!;
    const [box, logoBox, textBox] = [node.getBoundingClientRect(), logo.getBoundingClientRect(), text.getBoundingClientRect()];
    return { background: style.backgroundColor, border: `${style.borderTopWidth} ${style.borderTopColor}`, color: style.color, font: `${style.fontWeight} ${style.fontSize}/${style.lineHeight}`,
      family: style.fontFamily, padding: style.paddingLeft, height: box.height, logo: [logoBox.width, logoBox.height], logoLoaded: logo.complete && logo.naturalWidth > 0,
      gap: textBox.left - logoBox.right, logoSrc: logo.getAttribute('src') };
  });
  expect(spec).toMatchObject({ background: 'rgb(255, 255, 255)', border: '1px rgb(116, 119, 117)', color: 'rgb(31, 31, 31)', font: '500 14px/20px', padding: '12px', logo: [20, 20], logoLoaded: true });
  expect(spec.family).toMatch(/^googleSans, "?googleSans Fallback"?/); // self-hosted Google Sans (next/font/local), metric-matched fallback
  expect(spec.height).toBeGreaterThanOrEqual(40);
  expect(Math.abs(spec.gap - 10)).toBeLessThanOrEqual(0.5);
  expect(spec.logoSrc).toMatch(/g-logo.*\.svg$/);
  expect(await page.evaluate(() => [...document.fonts].some((face) => /^"?googleSans"?$/.test(face.family) && face.weight === '500' && face.status === 'loaded'))).toBe(true);
  // The fallback carries metric overrides computed from the font file (MAINT-02), not a bare family name.
  expect(await page.evaluate(() => [...document.fonts].some((face) => { const f = face as FontFace & { sizeAdjust?: string; ascentOverride?: string }; return /googleSans Fallback/.test(f.family) && !!f.sizeAdjust && f.sizeAdjust !== '100%' && f.ascentOverride !== 'normal'; }))).toBe(true);

  // Error states stay inside the login block, are announced and read left-aligned.
  for (const viewport of [{ width: 1440, height: 900 }, { width: 360, height: 740 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/login?error=signout_incomplete');
    const alert = block.getByRole('alert');
    await expect(alert).toContainText('서버의 세션 종료를 확인하지 못했습니다');
    const [alertBox, blockBox] = [await alert.boundingBox(), await block.boundingBox()];
    expect(alertBox!.x).toBeGreaterThanOrEqual(blockBox!.x - 0.5);
    expect(alertBox!.x + alertBox!.width).toBeLessThanOrEqual(blockBox!.x + blockBox!.width + 0.5);
    expect(await alert.evaluate((node) => getComputedStyle(node).textAlign)).toBe('left');
    await expectPageFrame(page, `login error at ${viewport.width}×${viewport.height}`);
    await page.screenshot({ path: info.outputPath(`login-error-${viewport.width}.png`), fullPage: true });
  }
  await page.goto('/login?error=oauth');
  await expect(block.getByRole('alert')).toContainText('Google 로그인이 완료되지 않았습니다');

  // Keyboard: Tab reaches the button; Enter starts OAuth once even when pressed again while pending;
  // the visitor returns to the page they asked for.
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`/login?next=${encodeURIComponent(target)}`);
  let reached = false;
  for (let step = 0; step < 25 && !reached; step++) {
    await pressTab(page);
    reached = await button.evaluate((node) => node === document.activeElement);
  }
  expect(reached).toBe(true);
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/login?**', async (route) => {
    if (route.request().method() === 'POST') await held;
    await route.continue();
  });
  await page.keyboard.press('Enter');
  const pending = block.getByRole('button', { name: 'Google로 이동하는 중…' });
  await expect(pending).toBeDisabled();
  await expect(pending).toHaveAttribute('aria-busy', 'true');
  await expect(block.getByRole('status')).toHaveText('Google 로그인 화면으로 이동하고 있습니다.');
  await page.keyboard.press('Enter');
  await pending.click({ force: true });
  await page.screenshot({ path: info.outputPath('login-pending.png') });
  release();
  await expect(page).toHaveURL(`${app}${target}`);
  await page.unroute('**/login?**');
  expect((await (await fetch(`${mock}/__state`)).json()).authorize).toHaveLength(1);
  // Signed in: /login sends the visitor straight on to the requested page.
  await page.goto(`/login?next=${encodeURIComponent('/library')}`);
  await expect(page).toHaveURL(`${app}/library`);
  await context.close();
});

test('STUDIO-REVIEW: local synthetic Studio copy covers populated, empty and error states; absent outside the local demo', async ({ page, request }, info) => {
  // Not the Studio: no database, no actions, COCONENNE_DEMO=1 on loopback only.
  for (const port of [3276, 3277]) {
    for (const path of ['/demo/studio', '/demo/studio/populated', '/demo/studio/empty/orders']) {
      expect((await request.get(`http://127.0.0.1:${port}${path}`, { maxRedirects: 0 })).status(), `${port}${path}`).toBe(404);
    }
  }
  await page.goto('/demo/studio');
  await expect(page).toHaveURL(/\/demo\/studio\/populated$/);
  const sections = [['', '요약'], ['orders', '주문·입금'], ['refunds', '환불'], ['products', '상품'], ['downloads', '다운로드'], ['analytics', '방문 분석'], ['analytics?analytics=api', '방문 분석'], ['audit', '감사 기록'], ['settings/security', '보안 설정']];
  for (const scenario of ['populated', 'empty', 'error']) {
    for (const [width, height] of [[1440, 900], [360, 740]]) {
      await page.setViewportSize({ width, height });
      for (const [section, name] of sections) {
        const response = await page.goto(`/demo/studio/${scenario}${section ? `/${section}` : ''}`);
        expect(response?.status()).toBe(200);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(new RegExp(`^${name}(합성 데이터)?$`)); // the review copy adds its badge
        await expect(page.getByText('합성 데이터 검토 화면')).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${scenario}/${section} ${width}`).toBe(0);
        // Review buttons never act.
        for (const button of await page.locator('main form button[type="submit"]:not([formmethod]):not(:has-text("적용"))').all()) await expect(button).toBeDisabled();
        if (scenario === 'error' && ['', 'orders', 'refunds', 'products', 'downloads', 'audit'].includes(section)) {
          await expect(page.locator('main').getByRole('alert').first()).toContainText('불러오지 못했습니다');
        }
        if (section === '' || section === 'downloads' || section.startsWith('analytics')) await page.screenshot({ path: info.outputPath(`review-${scenario}-${(section || 'summary').replace('?analytics=', '-')}-${width}.png`), fullPage: true });
      }
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  // Populated: the summary's chart table matches its card total; the 7-day preset narrows the range.
  await page.goto('/demo/studio/populated');
  const card = await page.locator('[class*="statLabel"]', { hasText: '입금 확인액' }).locator('xpath=following-sibling::p[1]').first().innerText();
  const table = page.locator('section', { has: page.getByRole('heading', { name: '일별 입금 확인액' }) }).locator('details table');
  const cells = await table.locator('tbody td').allTextContents(); // the table sits in a closed <details>
  const sum = cells.reduce((total, text) => total + Number(text.replace(/[^\d]/g, '')), 0);
  expect(sum).toBe(Number(card.replace(/[^\d]/g, '')));
  expect(cells).toHaveLength(30);
  await page.getByRole('group', { name: '기간' }).getByRole('link', { name: '7일' }).click();
  await expect(page.getByText(/^최근 7일 · /)).toBeVisible();
  expect(await table.locator('tbody tr').count()).toBe(7);
  // Empty: today's production shape, with honest empty states and the 12 unpriced drafts.
  await page.goto('/demo/studio/empty/products');
  await expect(page.locator('tbody tr')).toHaveCount(12);
  await expect(page.getByText('가격 미정').first()).toBeVisible();
  await page.goto('/demo/studio/empty/downloads');
  await expect(page.getByText('선택 기간에 유료 교재 다운로드 시도가 없습니다.').first()).toBeVisible();
  await expect(page.locator('[class*="statLabel"]', { hasText: '수신 확인 비율' }).first().locator('xpath=following-sibling::p[1]')).toHaveText('해당 없음');
  // Audit detail rows expand.
  await page.goto('/demo/studio/populated/audit?range=7d');
  await page.locator('tbody details summary').first().click();
  await expect(page.locator('tbody details[open] dl')).toBeVisible();

  // Current queues ignore the period; period statistics follow it.
  await page.goto('/demo/studio/populated');
  const queue = page.getByRole('region', { name: '지금 처리할 일' });
  const queue30 = await queue.innerText();
  await page.goto('/demo/studio/populated?range=7d');
  expect(await queue.innerText()).toBe(queue30);
  // Chart values on keyboard focus (also hover/touch): arrow keys move, the read-out is a polite status; End reaches the last day.
  const plot = page.getByRole('group', { name: /^일별 입금 확인액/ });
  await plot.focus();
  await page.keyboard.press('Home');
  const tip = page.locator('section', { has: page.getByRole('heading', { name: '일별 입금 확인액' }) }).getByRole('status');
  await expect(tip).toHaveText(/ · ₩[\d,]+$/);
  const firstTip = await tip.innerText();
  await page.keyboard.press('End');
  await expect(tip).not.toHaveText(firstTip);
  await page.keyboard.press('Escape');
  await expect(tip).toHaveText('');
  // Server-side paging and sorting; the totals do not depend on the page.
  await page.goto('/demo/studio/populated/orders');
  const pager = page.getByRole('navigation', { name: '목록 페이지' });
  const totalText = await pager.innerText();
  const firstPage = await page.locator('tbody tr').allInnerTexts();
  expect(firstPage).toHaveLength(25);
  await pager.getByRole('link', { name: '2쪽' }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(pager.getByRole('link', { name: '2쪽' })).toHaveAttribute('aria-current', 'page');
  const secondPage = await page.locator('tbody tr').allInnerTexts();
  expect(secondPage.some((row) => firstPage.includes(row))).toBe(false);
  expect((await pager.innerText()).match(/총 [\d,]+건/)?.[0]).toBe(totalText.match(/총 [\d,]+건/)?.[0]);
  await page.getByRole('columnheader', { name: /금액/ }).getByRole('link').click();
  await expect(page).toHaveURL(/sort=amount_desc/);
  await expect(page).not.toHaveURL(/page=2/); // a new order starts at page 1
  await expect(page.getByRole('columnheader', { name: /금액/ })).toHaveAttribute('aria-sort', 'descending');
  const amounts = (await page.locator('tbody tr td:nth-child(4)').allInnerTexts()).map((text) => Number(text.replace(/[^\d]/g, '')));
  expect(amounts).toEqual([...amounts].sort((a, b) => b - a));
  // Issue emphasised, series secondary; amounts right-aligned in tabular figures; short time with the exact KST time kept.
  const row = page.locator('tbody tr').first();
  await expect(row.locator('td').nth(0).locator('strong')).toHaveText(/^\d+월호$/);
  expect(await row.locator('td').nth(2).evaluate((cell) => [getComputedStyle(cell).textAlign, getComputedStyle(cell).fontVariantNumeric])).toEqual(['right', 'tabular-nums']);
  await expect(row.locator('time').first()).toHaveAttribute('title', /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} KST$/);
  // Security (review copy): two factors offer replacement; the error scenario shows a stuck replacement and a leftover.
  await page.goto('/demo/studio/populated/settings/security');
  await expect(page.locator('details').filter({ hasText: '이 인증 앱 교체' })).toHaveCount(2);
  await expect(page.getByRole('heading', { name: '휴대폰 앱에서 지우면?' })).toBeVisible();
  await page.goto('/demo/studio/error/settings/security');
  await expect(page.getByRole('region', { name: '인증 앱 교체 진행 중' })).toContainText('아직 제거하지 못했습니다');
  await expect(page.getByRole('region', { name: '승인 해제됐지만 인증 서버에 남은 인증 앱' })).toBeVisible();
  await page.goto('/demo/studio/empty/settings/security');
  await expect(page.locator('details').filter({ hasText: '이 인증 앱 교체' })).toHaveCount(0); // never the last factor
  // Visitor analytics. Default = Hobby (production's mode): status and dashboard link only, no figures, no summary country card.
  await page.goto('/demo/studio/populated/analytics');
  await expect(page.locator('main').getByRole('note').filter({ hasText: 'Hobby' })).toContainText('API가 없어');
  const dashboard = page.getByRole('link', { name: /Umami 대시보드 열기/ });
  await expect(dashboard).toHaveAttribute('target', '_blank');
  await expect(dashboard).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(page.getByRole('row', { name: /사이트 ID/ })).toContainText('설정됨');
  await expect(page.getByRole('row', { name: /수집 스위치/ })).toContainText('꺼짐');
  await expect(page.getByText('월 100,000 이벤트', { exact: false })).toBeVisible();
  await expect(page.getByText('보관 기간 6개월', { exact: false })).toBeVisible();
  await expect(page.getByRole('heading', { name: '방문 국가' })).toHaveCount(0);
  await page.goto('/demo/studio/populated');
  await expect(page.getByRole('heading', { name: '최근 주문' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /방문 국가/ })).toHaveCount(0);
  await page.goto('/demo/studio/populated/analytics?analytics=hobby-off');
  await expect(page.getByRole('link', { name: /Umami 대시보드 열기/ })).toHaveCount(0);
  await expect(page.getByText('UMAMI_DASHBOARD_URL)가 설정되지 않았습니다', { exact: false })).toBeVisible();
  // Future API mode (synthetic figures): estimates labelled apart from records; table totals match; range links keep the mode.
  await page.goto('/demo/studio/populated/analytics?analytics=api');
  await expect(page.getByRole('group', { name: '기간' }).getByRole('link', { name: '7일' })).toHaveAttribute('href', /analytics=api/);
  await expect(page.locator('main').getByRole('note').filter({ hasText: '추정치' })).toContainText('거래 기록');
  const views = page.locator('section', { has: page.getByRole('heading', { name: '일별 페이지뷰' }) });
  const viewCells = await views.locator('details table tbody td').allTextContents();
  const viewTotal = Number((await page.locator('[class*="statLabel"]', { hasText: '페이지뷰' }).first().locator('xpath=following-sibling::p[1]').innerText()).replace(/[^\d]/g, ''));
  expect(viewCells.reduce((sum, text) => sum + Number(text.replace(/[^\d]/g, '')), 0)).toBe(viewTotal);
  await expect(page.getByRole('heading', { name: '방문 국가' })).toBeVisible();
  await expect(page.getByText('대한민국').first()).toBeVisible();
  await page.goto('/demo/studio/populated?analytics=api');
  await expect(page.getByRole('heading', { name: /방문 국가 상위 5/ })).toBeVisible();
  await page.goto('/demo/studio/error/analytics?analytics=api');
  await expect(page.locator('main').getByRole('alert')).toContainText('timeout');
  await page.goto('/demo/studio/empty/analytics?analytics=api');
  await expect(page.getByText('선택 기간에 집계된 페이지뷰가 없습니다.')).toBeVisible();
});

test('NAV-01: navigation feedback — delayed bar, rapid clicks, query-only, back/forward, failures, pending filters, reduced motion', async ({ page, context }) => {
  // Deliberately delayed local responses: client navigations fetch RSC payloads (?_rsc=…); prefetches pass straight through.
  let delay = 0;
  let failNext = false;
  const fetched: string[] = [];
  await page.route((url) => url.searchParams.has('_rsc'), async (route) => {
    const request = route.request();
    if (request.headers()['next-router-prefetch']) return route.continue();
    fetched.push(new URL(request.url()).pathname + new URL(request.url()).search.replace(/[?&]_rsc=[^&]*/, ''));
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    if (failNext) { failNext = false; return route.fulfill({ status: 500, body: 'TEST ONLY failure' }); }
    return route.continue().catch(() => {}); // a superseded request may already be cancelled
  });
  // Record every change of the bar with a timestamp, from the first paint on.
  await page.addInitScript(() => {
    const log: { t: number; visible: boolean }[] = [];
    (window as unknown as { __nav: typeof log }).__nav = log;
    new MutationObserver(() => {
      const bar = document.querySelector('[data-nav-progress]');
      const visible = bar?.hasAttribute('data-visible') ?? false;
      if (log.at(-1)?.visible !== visible) log.push({ t: performance.now(), visible });
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-visible'] });
  });
  const bar = page.locator('[data-nav-progress]');
  const status = page.locator('[data-nav-status]');
  const shown = () => page.evaluate(() => (window as unknown as { __nav: { visible: boolean }[] }).__nav.filter((entry) => entry.visible).length);
  const clickAt = () => page.evaluate(() => performance.now());
  const nav = page.getByRole('navigation', { name: '주 메뉴' });

  await page.goto('/fonts/fumiune');
  await expect(bar).toHaveCount(1);
  await expect(bar).toHaveAttribute('aria-hidden', 'true');
  // Fast navigation (no added delay): the bar never appears.
  await nav.getByRole('link', { name: '프로젝트' }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await page.waitForTimeout(400);
  expect(await shown()).toBe(0);

  // Slow navigation: nothing for the first ~180 ms, then the bar and one polite announcement; both clear on arrival.
  delay = 1500;
  const t0 = await clickAt();
  await nav.getByRole('link', { name: '교재와 다이어리' }).click();
  await page.waitForTimeout(100);
  await expect(bar).not.toHaveAttribute('data-visible');
  await expect(bar).toHaveAttribute('data-visible', 'true');
  await expect(status).toHaveText('페이지를 불러오는 중입니다.');
  const firstShown = await page.evaluate(() => (window as unknown as { __nav: { t: number; visible: boolean }[] }).__nav.find((entry) => entry.visible)!.t);
  expect(firstShown - t0).toBeGreaterThanOrEqual(150);
  await expect(page).toHaveURL(/\/books$/);
  await expect(bar).not.toHaveAttribute('data-visible');
  await expect(status).toHaveText('');

  // Rapid successive clicks: the newest navigation wins, the bar shows once and clears.
  const before = await shown();
  await nav.getByRole('link', { name: '프로젝트' }).click();
  await nav.getByRole('link', { name: '소개' }).click();
  await nav.getByRole('link', { name: '교재와 다이어리' }).click(); // back to the page still shown: cancels the pending one
  await nav.getByRole('link', { name: '프로젝트' }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(bar).not.toHaveAttribute('data-visible');
  expect(await shown()).toBeLessThanOrEqual(before + 1);

  // Back / forward (traverse): ends hidden on the right page.
  await page.goBack();
  await expect(page).not.toHaveURL(/\/projects$/);
  await expect(bar).not.toHaveAttribute('data-visible');
  await page.goForward();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(bar).not.toHaveAttribute('data-visible');

  // Failed client navigation: Next falls back to a full page load; no stuck bar afterwards.
  failNext = true;
  await nav.getByRole('link', { name: '교재와 다이어리' }).click();
  await expect(page).toHaveURL(/\/books$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(bar).not.toHaveAttribute('data-visible');

  // Modifier-click opens a new tab: no in-page navigation and no bar.
  delay = 0;
  const [popup] = await Promise.all([context.waitForEvent('page'), nav.getByRole('link', { name: '소개' }).click({ modifiers: [process.platform === 'darwin' ? 'Meta' : 'Control'] })]);
  await popup.close();
  await expect(page).toHaveURL(/\/books$/);
  await page.waitForTimeout(300);
  await expect(bar).not.toHaveAttribute('data-visible');

  // Query-only change (Studio review copy): the bar follows ?range=7d, and the filter button shows pending at once
  // and ignores a second press (one request).
  delay = 1200;
  await page.goto('/demo/studio/populated');
  await page.getByRole('group', { name: '기간' }).getByRole('link', { name: '7일' }).click();
  await expect(bar).toHaveAttribute('data-visible', 'true');
  await expect(page).toHaveURL(/\/demo\/studio\/populated\?range=7d$/);
  await expect(bar).not.toHaveAttribute('data-visible');
  await page.goto('/demo/studio/populated/orders');
  await page.getByRole('combobox', { name: '상태' }).selectOption('paid');
  const apply = page.getByRole('button', { name: '필터 적용' });
  fetched.length = 0;
  await apply.click();
  const pending = page.getByRole('button', { name: '적용 중…' });
  await expect(pending).toHaveAttribute('aria-busy', 'true');
  await pending.click({ force: true });
  await expect(page).toHaveURL(/status=paid/);
  await expect(page.getByRole('button', { name: '필터 적용' })).toBeVisible();
  expect(fetched.filter((path) => path.includes('status=paid'))).toHaveLength(1);
  await expect(bar).not.toHaveAttribute('data-visible');

  // Reduced motion: a static bar, no sliding animation.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await bar.locator('span').evaluate((node) => getComputedStyle(node).animationName)).toBe('none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await bar.locator('span').evaluate((node) => getComputedStyle(node).animationName)).not.toBe('none');
});

test('NAV-02: streamed content keeps status codes and layout (Studio auth before Suspense; issue page 404)', async ({ request }) => {
  // Suspense boundaries sit below the checks that decide the response, so these never become 200.
  expect((await request.get('/books/not-a-real-issue', { maxRedirects: 0 })).status()).toBe(404);
  for (const path of ['/studio', '/studio/orders']) {
    const response = await request.get(`http://127.0.0.1:3277${path}`, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    expect(response.headers().location).toContain('/login?next=');
  }
});

test('ANALYTICS-01: Umami collection — public pages only, stripped payloads, PDF clicks as clicks; off by default; no reads without Studio access', async ({ browser, request }) => {
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const sends = async () => (await (await fetch(`${mock}/__state`)).json()).umamiSends as { type: string; payload: Record<string, unknown> }[];
  await control({ umamiSends: [], umamiCalls: [], umamiMode: 'ok', resetMfa: true, provider: 'google' });

  // Off by default: servers without COCONENNE_ANALYTICS_TRACKING=1 render no tracker at all.
  for (const origin of ['http://127.0.0.1:3275', 'http://127.0.0.1:3276']) {
    const html = await (await request.get(`${origin}/free-workbook`)).text();
    expect(html, origin).not.toContain('umami');
  }

  const context = await browser.newContext({ baseURL: app });
  const page = await context.newPage();
  const scripts: string[] = [];
  page.on('request', (req) => { if (req.url().includes('/umami/')) scripts.push(new URL(req.url()).pathname); });
  // A visit that starts on a private page loads nothing.
  await page.goto('/login?next=%2Flibrary&email=reader%40example.test');
  await page.waitForTimeout(500);
  expect(scripts).toEqual([]);
  // The first public page loads the tracker and sends one pageview: path only.
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '교재와 다이어리' }).click();
  await expect(page).toHaveURL(`${app}/books`);
  await expect.poll(async () => (await sends()).length).toBe(1);
  expect(scripts[0]).toBe('/umami/script.js');
  // A query string and hash on a public page are never sent.
  await page.goto('/books/bimoji-monthly-03?email=reader%40example.test&order=CN-261211-TEST0001#token=eyJabc.def.ghi');
  await expect.poll(async () => (await sends()).length).toBe(2);
  // Client navigation between public pages counts each page once.
  await page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '교재와 다이어리' }).click();
  await expect(page).toHaveURL(`${app}/books`);
  await expect.poll(async () => (await sends()).length).toBe(3);
  await page.locator('main').getByRole('link', { name: '무료 교재', exact: true }).click();
  await expect(page).toHaveURL(`${app}/free-workbook`);
  await expect.poll(async () => (await sends()).length).toBe(4);
  // The free PDF button is recorded as a click (the browser then leaves for the file). No page.route here: it holds every
  // request for a moment, and WebKit drops a held report when the page is left, which it does not do by itself.
  await page.getByRole('link', { name: /무료 워크북 PDF 받기/ }).first().click();
  await expect.poll(async () => (await sends()).filter((send) => send.payload.name).length).toBe(1);
  // Private pages after a public one: nothing is sent (login, auth, library, orders, studio, demo).
  await page.goto('/free-workbook');
  await expect.poll(async () => (await sends()).length).toBe(6);
  for (const path of ['/login', '/library', '/orders/5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c', '/studio', '/studio/analytics', '/demo/studio/populated', '/auth/callback']) {
    await page.goto(path).catch(() => {});
  }
  await page.waitForTimeout(800);
  const all = await sends();
  expect(all).toHaveLength(6);
  const urls = all.map((send) => send.payload.url);
  expect(urls).toEqual([`${app}/books`, `${app}/books/bimoji-monthly-03`, `${app}/books`, `${app}/free-workbook`, `${app}/free-workbook`, `${app}/free-workbook`]);
  // Client-side moves carry no referrer (the tracker's own value would be stale); the click names the page it happened on.
  expect(all[2].payload.referrer).toBeUndefined();
  const click = all.find((send) => send.payload.name)!;
  expect(click.payload).toMatchObject({ name: 'free_pdf_click', data: { placement: 'top' }, url: `${app}/free-workbook` });
  for (const send of all) {
    expect(send.type).toBe('event');
    expect(Object.keys(send.payload).every((key) => ['website', 'hostname', 'url', 'screen', 'language', 'referrer', 'name', 'data'].includes(key))).toBe(true);
    if (send.payload.referrer !== undefined) expect(send.payload.referrer).toMatch(/^https?:\/\/[^/]+$/);
  }
  const serialized = JSON.stringify(all);
  for (const leak of ['reader', 'example.test', 'CN-261211', 'eyJ', 'token', 'library', 'login', 'studio', 'orders', '?', '#']) expect(serialized, leak).not.toContain(leak);
  // An external referrer on arrival is reduced to its origin (no path or search terms).
  await page.goto('/fonts/fumiune', { referer: 'https://www.google.com/search?q=reader%40example.test' });
  await expect.poll(async () => (await sends()).length).toBe(7);
  expect((await sends())[6].payload).toMatchObject({ url: `${app}/fonts/fumiune`, referrer: 'https://www.google.com' });
  await context.close();

  // Studio reading needs full Studio authorization: a signed-in customer without a grant gets 403, and no Umami call is made.
  const customer = await browser.newContext({ baseURL: app });
  const tab = await customer.newPage();
  await tab.goto('/login?next=%2Fstudio%2Fanalytics');
  await tab.getByRole('button', { name: 'Google로 계속하기' }).click();
  await tab.waitForURL(signedIn);
  await tab.waitForLoadState('networkidle');
  expect((await tab.goto('/studio/analytics'))?.status()).toBe(403);
  expect((await request.get(`${app}/studio/analytics`, { maxRedirects: 0 })).status()).toBe(307);
  expect((await (await fetch(`${mock}/__state`)).json()).umamiCalls).toEqual([]);
  await customer.close();
});

test('ANALYTICS-02: production /studio in Umami Hobby mode — Studio authorization, settings status, private dashboard link, zero Umami API requests', async ({ browser, request }) => {
  const app = 'http://127.0.0.1:3278';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  const { totp } = await import('./support/totp.mjs');
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, umamiCalls: [], umamiSends: [], umamiMode: 'ok' });

  // Signed out: the route redirects to login before anything renders.
  const anonymous = await request.get(`${app}/studio/analytics`, { maxRedirects: 0 });
  expect(anonymous.status()).toBe(307);
  expect(anonymous.headers().location).toContain('/login?next=%2Fstudio%2Fanalytics');
  // Signed in without a grant: 403, no status page, no dashboard link.
  const context = await browser.newContext({ baseURL: app, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto('/login?next=%2Fstudio%2Fanalytics');
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await page.waitForURL(signedIn);
  await page.waitForLoadState('networkidle');
  const forbidden = await page.goto('/studio/analytics');
  expect(forbidden?.status()).toBe(403);
  await expect(page.getByRole('link', { name: /Umami 대시보드/ })).toHaveCount(0);
  // Granted but only aal1: the second-factor step, still no status page.
  await control({ grant: { enroll_until: new Date(Date.now() + 30 * 60_000).toISOString(), revoked: false } });
  await page.goto('/studio/analytics');
  await expect(page).toHaveURL(`${app}/studio/mfa?next=%2Fstudio%2Fanalytics`);
  await expect(page.getByRole('link', { name: /Umami 대시보드/ })).toHaveCount(0);
  // Enrol and verify (aal2): the real protected page.
  await page.getByLabel('인증 앱 이름').fill('hobby test');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  const secret = (await page.getByTestId('totp-secret').innerText()).trim();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp(secret));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await expect(page).toHaveURL(`${app}/studio/analytics`);
  await expect(page.getByRole('heading', { name: '방문 분석', exact: true, level: 1 })).toBeVisible();
  await expect(page.locator('main').getByRole('note').filter({ hasText: 'Hobby' })).toContainText('API가 없어');
  // Settings: configured, missing and optional; values and keys are never shown.
  const row = (name: RegExp) => page.getByRole('row', { name });
  await expect(row(/수집 스위치/)).toContainText('꺼짐');
  await expect(row(/사이트 ID/)).toContainText('설정됨');
  await expect(row(/추적 스크립트 주소/)).toContainText('없음');
  await expect(row(/수집 서버 주소/)).toContainText('없음 (선택)');
  await expect(row(/대시보드 링크/)).toContainText('설정됨');
  await expect(page.getByText('수집 꺼짐')).toBeVisible();
  const main = await page.locator('main').innerText();
  expect(main).not.toContain('4b7d2f1e');
  expect(main).not.toContain('127.0.0.1:54329');
  // The dashboard link: the owner's private dashboard, new tab, no opener/referrer; nothing embedded.
  const link = page.getByRole('link', { name: /Umami 대시보드 열기/ });
  await expect(link).toHaveAttribute('href', 'https://cloud.umami.is/analytics/us/websites/4b7d2f1e-1c2b-4a5d-9e8f-0a1b2c3d4e5f');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(page.locator('iframe')).toHaveCount(0);
  // No figures and no range toolbar; the summary has no country card.
  await expect(page.getByRole('group', { name: '기간' })).toHaveCount(0);
  await expect(page.getByText('추정 방문자', { exact: true })).toHaveCount(0);
  await page.getByRole('navigation', { name: '운영 메뉴' }).getByRole('link', { name: '요약', exact: true }).click();
  await expect(page.getByRole('heading', { name: '최근 주문' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /방문 국가/ })).toHaveCount(0);
  // Tracking is off on this server: no tracker on public pages.
  expect(await (await request.get(`${app}/free-workbook`)).text()).not.toContain('umami');
  // Zero Umami API requests in the whole flow, although an API URL is configured.
  const state = await mockState();
  expect(state.umamiCalls).toEqual([]);
  expect(state.umamiSends).toEqual([]);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/studio/analytics');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await context.close();
});


// ---------------------------------------------------------------------------------------------
// Bank-transfer checkout and Studio product registration (DEC-052), against the local mock with
// synthetic accounts, products, PDFs and covers only.

/** Opens a product's edit drawer from its list row (Studio → 상품) and returns the dialog, optionally on a tab. */
async function openDrawer(row: import('@playwright/test').Locator, tab?: string) {
  await row.getByRole('link', { name: /관리$/ }).click();
  const dialog = row.page().getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.evaluate((node) => Promise.all(node.getAnimations().map((animation) => animation.finished))); // slide-in done
  if (tab) await dialog.getByRole('tab', { name: tab }).click();
  return dialog;
}

async function operatorPage(browser: import('@playwright/test').Browser, app: string, next: string, viewport = { width: 1440, height: 900 }) {
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const { totp } = await import('./support/totp.mjs');
  const context = await browser.newContext({ baseURL: app, viewport });
  // Clipboard permissions exist in Chromium only; PW_BROWSER=webkit runs skip the grant (no copy-button checks there).
  if (browser.browserType().name() === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: app });
  const page = await context.newPage();
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await page.waitForURL(signedIn);
  await page.waitForLoadState('networkidle');
  await control({ grant: { enroll_until: new Date(Date.now() + 30 * 60_000).toISOString(), revoked: false } });
  await page.goto('/studio');
  await page.getByLabel('인증 앱 이름').fill('checkout test');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  const secret = (await page.getByTestId('totp-secret').innerText()).trim();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp(secret));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await expect(page).toHaveURL(`${app}/studio`);
  return { context, page };
}

test('NAV-03: 스튜디오 header link only for an active operator grant (before and after MFA); fails closed; /studio still requires MFA (local mock)', async ({ browser }, info) => {
  test.setTimeout(120_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: false, products: [], rpc: [], shop: 'reset', accessError: false });
  const nav = (page: Page) => page.getByRole('navigation', { name: '주 메뉴' });
  const order = async (page: Page) => nav(page).locator('ul > li > a:not([hreflang])').evaluateAll((links) => links.map((a) => a.textContent!.replace('↗', '').trim()));
  const publicOrder = ['Mellow', '프로젝트', '교재와 다이어리', '소개', '내 서재'];
  try {
    // Signed out: no link, and the public order is unchanged.
    const anon = await browser.newContext({ baseURL: app });
    const visitor = await anon.newPage();
    await visitor.goto('/books');
    expect(await order(visitor)).toEqual(publicOrder);
    expect(await visitor.content()).not.toContain('스튜디오');
    await anon.close();

    // Ordinary signed-in customer (no grant): no link.
    const customer = await browser.newContext({ baseURL: app, viewport: { width: 1440, height: 900 } });
    const page = await customer.newPage();
    await page.goto('/login?next=%2Flibrary');
    await page.getByRole('button', { name: 'Google로 계속하기' }).click();
    await expect(page).toHaveURL(`${app}/library`);
    await page.goto('/books');
    await expect(page.getByRole('button', { name: /계정 메뉴/ })).toBeVisible();
    expect(await order(page)).toEqual(publicOrder);

    // Same user granted, before MFA (aal1): link right after 내 서재; /studio still sends to /studio/mfa.
    await control({ grant: { enroll_until: null, revoked: false } });
    await page.goto('/books');
    expect(await order(page)).toEqual([...publicOrder, '스튜디오']);
    const studio = nav(page).getByRole('link', { name: '스튜디오' });
    await expect(studio).toHaveAttribute('href', '/studio');
    await expect(studio).not.toHaveAttribute('aria-current', /.+/);
    await studio.click();
    await expect(page).toHaveURL(new RegExp(`${app}/studio/mfa\\?next=`));
    await expect(nav(page).getByRole('link', { name: '스튜디오' })).toHaveAttribute('aria-current', 'true'); // a /studio route
    await page.screenshot({ path: info.outputPath('nav-studio-before-mfa-1440.png') });

    // Grant lookup failure: the link disappears (fail closed); the page still renders.
    await control({ accessError: true });
    await page.goto('/books');
    expect(await order(page)).toEqual(publicOrder);
    await control({ accessError: false });

    // After MFA (aal2 operator): link shown and current on /studio and below.
    await control({ grant: { enroll_until: new Date(Date.now() + 30 * 60_000).toISOString(), revoked: false } });
    const { totp } = await import('./support/totp.mjs');
    await page.goto('/studio');
    await page.getByLabel('인증 앱 이름').fill('nav test');
    await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
    const secret = (await page.getByTestId('totp-secret').innerText()).trim();
    await page.getByLabel('인증 앱의 6자리 코드').fill(totp(secret));
    await page.getByRole('button', { name: '등록 확인' }).click();
    await expect(page).toHaveURL(`${app}/studio`);
    await expect(nav(page).getByRole('link', { name: '스튜디오' })).toHaveAttribute('aria-current', 'page');
    await page.goto('/studio/products');
    await expect(nav(page).getByRole('link', { name: '스튜디오' })).toHaveAttribute('aria-current', 'true');
    await page.goto('/books');
    await expect(nav(page).getByRole('link', { name: '스튜디오' })).toBeVisible();
    await expect(nav(page).getByRole('link', { name: '교재와 다이어리' })).toHaveAttribute('aria-current', 'page');
    await page.screenshot({ path: info.outputPath('nav-studio-1440.png') });

    // Mobile: inside the 메뉴 panel, after 내 서재, no sideways overflow.
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/books');
    await expect(nav(page).getByRole('link', { name: '스튜디오' })).toBeHidden();
    await nav(page).getByRole('button', { name: '메뉴' }).click();
    await expect(nav(page).getByRole('link', { name: '스튜디오' })).toBeVisible();
    expect(await order(page)).toEqual([...publicOrder, '스튜디오']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.screenshot({ path: info.outputPath('nav-studio-menu-360.png') });
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1440, height: 900 });

    // Revoked grant: the link disappears on the next page, and /studio is refused.
    await control({ grant: { enroll_until: null, revoked: true } });
    await page.goto('/books');
    expect(await order(page)).toEqual(publicOrder);
    expect((await page.goto('/studio'))!.status()).toBe(403);
    // Nothing about grants reaches the browser beyond the link itself.
    await control({ grant: { enroll_until: null, revoked: false } });
    const html = await (await page.goto('/books'))!.text();
    expect(html).not.toMatch(/enroll_until|approved_factors|"granted"/);
    await customer.close();
  } finally {
    await control({ grant: null, resetMfa: true, accessError: false });
  }
});

test('CHECKOUT-01: bank-transfer order to verified download; snapshots survive account edits; tampering, duplicates and missing accounts refused (local mock)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], storage: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  try {
    // Signed out: exact price and bank names, a login step, no account numbers anywhere.
    const signedOut = await request.get(`${app}/books/bimoji-monthly-01`);
    const html = await signedOut.text();
    expect(html).toContain('₩1,500');
    expect(html).toContain('로그인하고 주문하기');
    expect(html).not.toContain('000-0000-0001');
    expect(html).toContain('월간 교재 1권 판매 중 · 11권 준비 중');

    const { context, page } = await operatorPage(browser, app, '/books/bimoji-monthly-01');
    await page.goto('/books/bimoji-monthly-01');
    const form = page.locator('form', { has: page.getByRole('heading', { name: '계좌이체로 주문' }) });
    await expect(form.getByText('₩1,500').first()).toBeVisible();
    await expect(form.getByRole('radio')).toHaveCount(2);
    await expect(form).not.toContainText('000-0000-0001');
    await page.screenshot({ path: info.outputPath('checkout-1440.png'), fullPage: true });

    // A tampered price is refused by the database, never charged.
    await form.getByRole('radio', { name: '테스트은행' }).check();
    await form.getByLabel('입금자명').fill('합성 입금자');
    await form.getByRole('checkbox').check();
    await form.locator('input[name="expectedPrice"]').evaluate((input: HTMLInputElement) => { input.value = '1'; });
    await form.getByRole('button', { name: '₩1,500 주문하기' }).click();
    await expect(page.locator('main').getByRole('alert')).toContainText('교재 가격이 바뀌었습니다');
    expect((await mockState()).shop.shopOrders).toHaveLength(0);

    // The real order: instructions from the stored snapshot, with copy buttons.
    await form.getByRole('radio', { name: '테스트은행' }).check();
    await form.getByLabel('입금자명').fill('합성 입금자');
    await form.getByRole('checkbox').check();
    await form.getByRole('button', { name: '₩1,500 주문하기' }).dblclick();
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
    const orderUrl = page.url();
    const instructions = page.locator('section', { has: page.getByRole('heading', { name: '입금 안내' }) });
    for (const text of ['₩1,500', '테스트은행', '000-0000-0001', '합성 예금주', '합성 입금자']) await expect(instructions).toContainText(text);
    // WebKit refuses to read the clipboard here: record what the page writes, and still let the real write happen.
    if (isWebKit(page)) await page.evaluate(() => {
      const write = navigator.clipboard.writeText.bind(navigator.clipboard);
      navigator.clipboard.writeText = (text) => { document.documentElement.dataset.copied = text; return write(text); };
    });
    await instructions.getByRole('button', { name: '계좌번호 복사' }).click();
    expect(await (isWebKit(page) ? page.evaluate(() => document.documentElement.dataset.copied) : page.evaluate(() => navigator.clipboard.readText()))).toBe('000-0000-0001');
    await expect(instructions.getByRole('status').filter({ hasText: '복사했습니다' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '파일 받기' })).toHaveCount(0);
    let shop = (await mockState()).shop;
    expect(shop.shopOrders).toHaveLength(1); // double click: one order
    // A repeated submission returns the same order.
    await page.goto('/books/bimoji-monthly-01');
    await form.getByRole('radio', { name: '예시뱅크' }).check();
    await form.getByLabel('입금자명').fill('다른 이름');
    await form.getByRole('checkbox').check();
    await form.getByRole('button', { name: '₩1,500 주문하기' }).click();
    await expect(page).toHaveURL(orderUrl);
    await expect(instructions).toContainText('테스트은행');

    // “입금했습니다” records a notice only: still waiting, no download.
    await page.getByRole('button', { name: '입금했습니다' }).click();
    await expect(page.getByText('입금 알림을 받았습니다')).toBeVisible();
    await expect(page.getByRole('heading', { name: '입금 대기' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '파일 받기' })).toHaveCount(0);
    await page.goto('/library');
    await expect(page.getByRole('link', { name: '입금 안내 보기' })).toBeVisible();
    await expect(page.locator('main')).toContainText('₩1,500');

    // Studio → 설정 → 입금 계좌: edit the used account, deactivate the other, add one (starts inactive).
    await page.goto('/studio/settings/payment-accounts');
    await expect(page.getByRole('navigation', { name: '설정 메뉴' }).getByRole('link', { name: '입금 계좌' })).toHaveAttribute('aria-current', 'page');
    const first = page.getByRole('listitem').filter({ hasText: '000-0000-0001' });
    await first.getByText('정보 수정').click();
    await first.getByLabel('계좌번호').fill('999-9999-9999');
    await first.getByRole('button', { name: '저장' }).click();
    await expect(page.getByRole('status').filter({ hasText: '기존 주문의 입금 안내는 그대로' })).toBeVisible();
    await page.getByRole('listitem').filter({ hasText: '예시뱅크' }).getByRole('button', { name: '사용 중지' }).click();
    await expect(page.getByRole('status').filter({ hasText: '계좌 사용을 중지했습니다' })).toBeVisible();
    await page.getByRole('region', { name: '계좌 추가' }).getByLabel('은행').fill('새테스트은행');
    await page.getByRole('region', { name: '계좌 추가' }).getByLabel('계좌번호').fill('111-1111-1111');
    await page.getByRole('region', { name: '계좌 추가' }).getByLabel('예금주').fill('합성 예금주');
    await page.getByRole('button', { name: '계좌 추가' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: '새테스트은행' })).toContainText('사용 안 함');
    await page.screenshot({ path: info.outputPath('studio-payment-accounts-1440.png'), fullPage: true });
    const audit = (await mockState()).audit.filter((row: { kind: string }) => row.kind.startsWith('payment_account_'));
    expect(JSON.stringify(audit)).not.toMatch(/999-9999|111-1111|합성 예금주|새테스트은행/);
    // The existing order keeps its original destination; new orders see only the active bank.
    await page.goto(orderUrl);
    await expect(instructions).toContainText('000-0000-0001');
    await expect(instructions).not.toContainText('999-9999-9999');

    // Operator confirmation: wrong amount refused, then the real deposit.
    await page.goto('/studio/orders?status=awaiting_payment&open=1');
    const row = page.getByRole('row').filter({ hasText: '365일' }).first();
    await expect(row).toContainText('입금자 합성 입금자');
    await expect(row).toContainText('고객 입금 알림');
    await row.getByText('입금 확인').first().click();
    await row.getByLabel('입금 확인 참조').fill('bank-ref-synthetic');
    await row.getByLabel('통장에 실제로 들어온 금액(원)').fill('1000');
    await row.getByRole('checkbox').check();
    await row.getByRole('button', { name: '입금 확인' }).click();
    await expect(page.locator('main').getByRole('alert')).toContainText('주문 금액과 다릅니다');
    const again = page.getByRole('row').filter({ hasText: '365일' }).first();
    await again.getByText('입금 확인').first().click();
    await again.getByLabel('입금 확인 참조').fill('bank-ref-synthetic');
    await again.getByLabel('통장에 실제로 들어온 금액(원)').fill('1,500');
    await again.getByRole('checkbox').check();
    await again.getByRole('button', { name: '입금 확인' }).click();
    await expect(page.locator('main').getByRole('alert')).toHaveCount(0);
    shop = (await mockState()).shop;
    expect(shop.shopOrders[0].status).toBe('paid');

    // Download: verified full receipt through a signed Storage URL.
    await page.goto(orderUrl);
    await page.getByRole('checkbox', { name: '위 다운로드 안내를 확인했습니다.' }).check();
    await page.getByRole('button', { name: '교재 파일 받기' }).click();
    await expect(page.locator('main').getByRole('status').filter({ hasText: '전체 파일을 수신했습니다' })).toBeVisible({ timeout: 15_000 });

    // The page refreshes itself after the download. Leaving before that is done takes WebKit back to the old address (DEC-141).
    await page.waitForLoadState('networkidle');

    // Mobile checkout layout.
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/books/bimoji-monthly-01');
    await expect(form.getByRole('radio')).toHaveCount(1); // only the active bank
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.screenshot({ path: info.outputPath('checkout-360.png'), fullPage: true });

    // No active account: ordering is closed with a clear reason.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/studio/settings/payment-accounts');
    await page.getByRole('listitem').filter({ hasText: '테스트은행' }).first().getByRole('button', { name: '사용 중지' }).click();
    await expect(page.locator('main').getByRole('alert').filter({ hasText: '사용 중인 입금 계좌가 없습니다' })).toBeVisible();
    await page.goto('/books/bimoji-monthly-01');
    await expect(page.getByText('입금 계좌가 준비되지 않아 지금은 계좌이체 주문을 받지 않습니다.')).toBeVisible();
    await expect(page.getByRole('button', { name: /주문하기/ })).toHaveCount(0);
    await expect(page.locator('footer')).toContainText('월간 교재 12권 판매 준비 중');
    await context.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

// The run counts as badges (icon + words): done, active, failed, unresolved, waiting, then the total.
const runCounts = (done: number, active: number, failed: number, waiting: number, total: number, unresolved = 0) =>
  new RegExp(`완료 ${done}\\D*진행 중 ${active}\\D*실패 ${failed}\\D*결과 확인 필요 ${unresolved}\\D*대기 ${waiting}\\D*모두 ${total}개`);

test('PRODUCT-P0-02: every file of a bulk registration fails after the products were made: the result says that the drafts exist, and a retry makes none twice (local mock)', async ({ browser }, info) => {
  test.setTimeout(90_000);
  const app = 'http://127.0.0.1:3277', mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) }), slugs = async () => (await (await fetch(`${mock}/__state`)).json()).shop.shopProducts.map((p: { slug: string }) => p.slug).sort();
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' }); await control({ shop: { seed: 'two', product: false } });
  try {
    const { context, page } = await operatorPage(browser, app, '/studio/products/bulk'); await page.goto('/studio/products/bulk');
    await page.getByLabel('PDF 여러 개').setInputFiles(['a', 'b'].map((name, n) => ({ name: `synthetic-${name}.pdf`, mimeType: 'application/pdf', buffer: Buffer.concat([Buffer.from('%PDF-1.4\n% TEST ONLY synthetic\n'), Buffer.alloc(1024 + n, 7)]) })));
    await page.getByRole('button', { name: '검토하기' }).click();
    for (const n of [1, 2]) {
      await page.getByRole('button', { name: '행 추가' }).click(); const item = page.getByRole('listitem', { name: `상품 ${n}` });
      await item.getByLabel('분류').selectOption('handwriting'); await item.getByLabel('제목').fill(`합성 교재 ${n}`); await item.getByLabel('PDF', { exact: true }).click(); await page.getByRole('option', { name: n === 1 ? /synthetic-a\.pdf/ : /synthetic-b\.pdf/ }).click();
    }
    await page.getByLabel(/표의 최종 값과 파일 연결을 모두 확인했습니다/).check(); await control({ shop: { failPut: 99 } });
    await page.getByRole('button', { name: '준비 중 상태로 저장' }).click();
    const run = page.getByRole('region', { name: /C\. 등록 진행·결과/ }), summary = run.getByLabel('등록 결과 요약');
    await expect(run.getByRole('heading', { name: /초안만 만들어짐/ })).toBeVisible({ timeout: 20_000 });
    await expect(summary).toContainText('상품 초안 2개가 만들어졌지만, 끝까지 등록된 상품은 없습니다.'); await expect(summary).not.toContainText('등록된 상품이 없습니다'); await expect(run.locator('[data-created]')).toHaveText('만들어진 초안 2개');
    await expect(run.getByRole('list', { name: '실패한 상품' }).getByText('일부 저장 · 초안 있음')).toHaveCount(2); expect(await slugs()).toEqual(['handwriting-000001', 'handwriting-000002']);
    await page.screenshot({ path: info.outputPath('studio-bulk-drafts-1440.png'), fullPage: true });
    await control({ shop: { failPut: 0 } }); await run.getByRole('button', { name: '끝나지 않은 단계 다시 시도' }).click();
    await expect(run.getByRole('heading', { name: /모두 등록됨/ })).toBeVisible({ timeout: 20_000 }); expect(await slugs()).toEqual(['handwriting-000001', 'handwriting-000002']);
    await context.close();
  } finally { await control({ shop: 'reset' }); }
});

test('PRODUCT-01: Studio registers products singly and in bulk by category with allocated URLs, explicit file mapping, review, per-item results and idempotent retry (local mock)', async ({ browser }, info) => {
  test.setTimeout(150_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two', product: false } });
  // Synthetic files only.
  const pdfBytes = (n: number) => Buffer.concat([Buffer.from('%PDF-1.4\n% TEST ONLY synthetic\n'), Buffer.alloc(n, 7)]);
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cfc0f01f0005000201e221bc330000000049454e44ae426082', 'hex');
  try {
    const { context, page } = await operatorPage(browser, app, '/studio/products');
    await page.goto('/studio/products');
    await expect(page.getByRole('link', { name: '상품 등록', exact: true })).toBeVisible();
    await page.getByRole('link', { name: '여러 상품 등록' }).click();
    await expect(page).toHaveURL(`${app}/studio/products/bulk`);
    await expect(page.getByRole('navigation', { name: '운영 메뉴' }).first().getByRole('link', { name: '상품', exact: true })).toHaveAttribute('aria-current', 'page');
    // No slug input anywhere; the format is shown, not reserved.
    await expect(page.getByLabel(/주소 이름|slug/)).toHaveCount(0);

    // A. File preparation: pickers only; nothing is reserved or uploaded.
    await expect(page.getByRole('heading', { name: /^A\. 파일 준비/ })).toBeVisible();
    await page.getByLabel('PDF 여러 개').setInputFiles([
      { name: 'synthetic-a.pdf', mimeType: 'application/pdf', buffer: pdfBytes(2048) },
      { name: 'synthetic-b.pdf', mimeType: 'application/pdf', buffer: pdfBytes(4096) },
    ]);
    await page.getByLabel('표지 이미지 여러 개').setInputFiles([{ name: 'cover-a.png', mimeType: 'image/png', buffer: png }]);
    await expect(page.getByRole('region', { name: '파일 맞추기' })).toContainText('내용 검증이 아니며');
    // B. Review and edit: rows entered by hand (each new row opens its editor).
    await page.getByRole('button', { name: '검토하기' }).click();
    await page.getByRole('button', { name: '행 추가' }).click();
    await page.getByRole('button', { name: '행 추가' }).click();
    const item = (n: number) => page.getByRole('listitem', { name: `상품 ${n}` });
    await item(1).getByLabel('분류').selectOption('handwriting');
    await expect(item(1).getByText('형식 /products/handwriting-000001 · 번호는 저장 때')).toBeVisible();
    await item(1).getByLabel('제목').fill('합성 교재 A');
    await item(1).getByLabel('가격(원)').fill('2,000');
    await item(1).getByLabel('소개').fill('TEST ONLY 소개 A');
    await item(2).getByLabel('분류').selectOption('diary');
    await item(2).getByLabel('제목').fill('합성 다이어리 B');
    await item(2).getByLabel('시작 연도').fill('2027'); // needs a dated diary: reported in review
    // Files are mapped explicitly; nothing is preselected.
    await expect(item(1).getByLabel('PDF', { exact: true })).toHaveValue('선택 안 함');
    const choose = async (n: number, label: string, option: RegExp) => { await item(n).getByLabel(label, { exact: true }).click(); await page.getByRole('option', { name: option }).click(); };
    await choose(1, 'PDF', /synthetic-a\.pdf/);
    await choose(1, '표지', /cover-a\.png/);
    await choose(2, 'PDF', /synthetic-a\.pdf/); // same file twice on purpose
    // Blocking problems and sale warnings are separate; a missing price is only a sale warning.
    await expect(item(2)).toContainText('날짜 범위는 날짜 있는 다이어리에만');
    await expect(item(1)).toContainText('같은 PDF를 두 상품에 연결');
    await expect(item(2).getByText('판매 전 가격 입력')).toBeVisible();
    await expect(page.getByRole('button', { name: '저장 불가 2', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '준비 중 상태로 저장' })).toBeDisabled();
    expect((await mockState()).shop.categories.map((c: { next_number: number }) => c.next_number)).toEqual([1, 1, 1]); // review reserves nothing
    await page.screenshot({ path: info.outputPath('studio-bulk-review-1440.png'), fullPage: true });

    // Fix the problems. Row B: its creation succeeds but the answer is lost once (as if the network dropped);
    // the run resolves it from the server's state and continues, without creating anything twice.
    await item(2).getByLabel('날짜').selectOption('dated');
    await item(2).getByLabel('기간(개월)').fill('12');
    await item(2).getByLabel('색상').fill('합성 초록');
    await choose(2, 'PDF', /synthetic-b\.pdf/);
    await expect(item(2).getByText('✓ 초안 저장 가능')).toBeVisible();
    await expect(page.getByRole('button', { name: '초안 저장 가능 2', exact: true })).toBeVisible();
    await control({ shop: { loseCreate: ['합성 다이어리 B'], failPut: 0 } });
    // The final review says drafts are not published; one explicit confirmation before anything is saved.
    await expect(page.getByText('저장해도 공개되지 않고 고객에게 보이지 않습니다')).toBeVisible();
    await expect(page.getByRole('button', { name: '준비 중 상태로 저장' })).toBeDisabled();
    await page.getByLabel(/표의 최종 값과 파일 연결을 모두 확인했습니다/).check();
    // A's first upload (its cover) is refused once by storage: A fails at that step; B completes.
    await control({ shop: { failPut: 1, faults: [] } });
    await page.getByRole('button', { name: '준비 중 상태로 저장' }).click();
    const run = page.getByRole('region', { name: /C\. 등록 진행·결과/ });
    await expect(run.getByRole('heading', { name: /일부 등록됨/ })).toBeVisible({ timeout: 20_000 });
    await expect(run.getByRole('group', { name: '진행 상황' })).toContainText(runCounts(1, 0, 1, 0, 2));
    await expect(run.getByRole('list', { name: '실패한 상품' })).toContainText('표지 올리기 단계: 파일 저장소가 오류로 응답해');
    // HTTP 500 is a storage error, not a file-size problem; the status is in the diagnostic details.
    await expect(run.getByRole('list', { name: '실패한 상품' })).not.toContainText('크기 제한');
    await expect(run.getByRole('list', { name: '실패한 상품' })).toContainText('CN_STORAGE_ERROR');
    await expect(run.getByRole('list', { name: '실패한 상품' })).toContainText('저장소 응답 HTTP 500');
    let shop = (await mockState()).shop;
    expect(shop.shopProducts.map((p: { slug: string }) => p.slug).sort()).toEqual(['diary-000001', 'handwriting-000001']);
    expect(shop.requests).toBe(2);
    const a = shop.shopProducts.find((p: { slug: string }) => p.slug === 'handwriting-000001');
    expect([a.status, a.price_krw, a.verified, a.asset, a.cover_path]).toEqual(['draft', 2000, false, null, null]);
    const b0 = shop.shopProducts.find((p: { slug: string }) => p.slug === 'diary-000001');
    expect([b0.verified, b0.asset?.byte_length]).toEqual([true, pdfBytes(4096).length]);
    await expect(run.getByRole('link', { name: 'handwriting-000001' })).toBeVisible();
    await page.screenshot({ path: info.outputPath('studio-bulk-partial-1440.png'), fullPage: true });

    // Retry: only A's unfinished steps run (A is not created again); nothing is created twice.
    await run.getByRole('button', { name: '끝나지 않은 단계 다시 시도' }).click();
    await expect(run.getByRole('heading', { name: /모두 등록됨/ })).toBeVisible({ timeout: 20_000 });
    shop = (await mockState()).shop;
    expect(shop.shopProducts.map((p: { slug: string }) => p.slug).sort()).toEqual(['diary-000001', 'handwriting-000001']);
    expect(shop.categories.find((c: { code: string }) => c.code === 'diary').next_number).toBe(2);
    expect(shop.requests).toBe(2);
    expect(shop.shopProducts.find((p: { slug: string }) => p.slug === 'handwriting-000001').cover_path).toMatch(/^products\//);
    const a2 = shop.shopProducts.find((p: { slug: string }) => p.slug === 'handwriting-000001');
    expect([a2.verified, a2.asset?.byte_length]).toEqual([true, pdfBytes(2048).length]);
    const b = shop.shopProducts.find((p: { slug: string }) => p.slug === 'diary-000001');
    expect([b.dated, b.duration_months, b.colour, b.verified]).toEqual([true, 12, '합성 초록', true]);
    expect(shop.shopProducts.every((p: { status: string }) => p.status === 'draft')).toBe(true);
    expect(shop.batches).toHaveLength(1);
    expect(shop.batches[0].state).toBe('finished');

    // Single registration: same fields, one row, its own file inputs; a refused save allocates nothing.
    await page.goto('/studio/products/new');
    await page.getByLabel('분류').selectOption('diary');
    await page.getByLabel('제목').fill('합성 다이어리 C');
    await control({ shop: { failCreate: ['합성 다이어리 C'] } });
    await page.getByRole('button', { name: '검토하기' }).click();
    await page.getByLabel(/표의 최종 값과 파일 연결을 모두 확인했습니다/).check();
    await page.getByRole('button', { name: '준비 중 상태로 저장' }).click();
    await expect(page.getByRole('status').filter({ hasText: '0개 완료 · 1개 미완료' })).toBeVisible();
    await control({ shop: { failCreate: [] } });
    await page.getByRole('button', { name: '실패한 항목 다시 시도' }).click();
    await expect(page.getByText(`${app}/products/diary-000002`)).toBeVisible();
    await page.screenshot({ path: info.outputPath('studio-product-new-1440.png'), fullPage: true });

    // Drafts are invisible; publishing A puts it in /books from database data only, at /products/<slug>.
    expect((await fetch(`${app}/products/handwriting-000001`, { redirect: 'manual' })).status).toBe(404);
    expect((await fetch(`${app}/books/handwriting-000001`, { redirect: 'manual' })).status).toBe(404); // no redirect that reveals a draft
    await page.goto('/studio/products');
    const productRow = page.getByRole('row').filter({ hasText: '합성 교재 A' });
    await expect(productRow).toContainText('/products/handwriting-000001');
    const publishA = await openDrawer(productRow, '공개 설정');
    await publishA.getByRole('button', { name: '공개로 변경' }).click();
    await expect.poll(async () => (await mockState()).shop.shopProducts.find((p: { slug: string }) => p.slug === 'handwriting-000001').status).toBe('published');
    await page.goto('/books');
    await expect(page.getByRole('region', { name: '다른 교재' }).getByRole('link', { name: /합성 교재 A/ })).toHaveAttribute('href', '/products/handwriting-000001');
    await page.goto('/products/handwriting-000001');
    await expect(page.getByRole('heading', { name: '합성 교재 A', level: 1 })).toBeVisible();
    await expect(page.getByText('TEST ONLY 소개 A')).toBeVisible();
    await expect(page.getByRole('img', { name: '합성 교재 A 표지' })).toHaveAttribute('src', new RegExp(`/storage/v1/object/public/product-covers/products/${a.id}/`));
    await expect(page.getByRole('heading', { name: '계좌이체로 주문' })).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://coconenne.net/products/handwriting-000001'); // DEC-087: always the production origin
    await expect(page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '교재와 다이어리' })).toHaveAttribute('aria-current', 'true');

    // Category change keeps the URL: A becomes a diary, still at /products/handwriting-000001, now listed on /diaries.
    await page.goto('/studio/products?category=handwriting');
    await expect(page.getByRole('row').filter({ hasText: '합성 다이어리 B' })).toHaveCount(0); // filter by category
    const rowA = page.getByRole('row').filter({ hasText: '합성 교재 A' });
    const drawerA = await openDrawer(rowA);
    await expect(drawerA.getByText('분류를 바꿔도 상품 주소는 바뀌지 않습니다')).toBeVisible();
    await drawerA.getByLabel('분류').selectOption('diary');
    await expect(drawerA.locator('[data-fixed-text]')).toContainText('시리즈로 묶인 다이어리'); // visitors read the series texts
    await drawerA.getByRole('button', { name: '정보 저장' }).click();
    await expect.poll(async () => (await mockState()).shop.shopProducts.find((p: { slug: string }) => p.slug === 'handwriting-000001').category).toBe('diary');
    await page.goto('/diaries');
    await expect(page.getByRole('link', { name: /합성 교재 A/ })).toHaveAttribute('href', '/products/handwriting-000001');
    await page.goto('/products/handwriting-000001');
    await expect(page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '교재와 다이어리' })).toHaveAttribute('aria-current', 'true');
    // Font products cannot be published in this release.
    await page.goto('/studio/products');
    const rowB = page.getByRole('row').filter({ hasText: '합성 다이어리 B' });
    const drawerB = await openDrawer(rowB);
    await drawerB.getByLabel('분류').selectOption('font');
    await drawerB.getByRole('button', { name: '정보 저장' }).click();
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('다이어리 정보'); // diary details must be cleared first; shown in the drawer
    await page.screenshot({ path: info.outputPath('studio-products-1440.png') }); // viewport: the drawer is open
    await context.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('PRODUCT-02: file names suggest category and details only; manual values survive re-applying; every mapping and the batch are confirmed; retry does not duplicate (local mock)', async ({ browser }, info) => {
  test.setTimeout(150_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two', product: false } });
  const pdf = (name: string, n: number) => ({ name, mimeType: 'application/pdf', buffer: Buffer.concat([Buffer.from('%PDF-1.4\n% TEST ONLY synthetic\n'), Buffer.alloc(n, 7)]) });
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cfc0f01f0005000201e221bc330000000049454e44ae426082', 'hex');
  try {
    const { context, page } = await operatorPage(browser, app, '/studio/products/bulk');
    await page.goto('/studio/products/bulk');
    await page.getByLabel('PDF 여러 개').setInputFiles([
      pdf('diary_dated_2027-2031_sage.pdf', 1024), pdf('diary_undated_5y_sage.pdf', 2048), pdf('handwriting_month-01.pdf', 3072),
      pdf('bimoji-monthly-01.pdf', 3500), pdf('다이어리_날짜있음_2027-01_2027-06_오트밀.pdf', 4096),
    ]);
    await page.getByLabel('표지 이미지 여러 개').setInputFiles([
      { name: 'diary_dated_2027-2031_sage.png', mimeType: 'image/png', buffer: png },
      { name: 'diary_undated_5y_sage-cover.png', mimeType: 'image/png', buffer: png },
    ]);
    // Analysis table (collapsed in A. 파일 준비): suggestions, 확인 필요 with reasons, duplicates and cover thumbnails; nothing reserved.
    await page.getByText(/^파일 이름 분석 5개/).click();
    const analysis = page.getByRole('table', { name: '파일 이름 분석' });
    const line = (name: string) => analysis.getByRole('row').filter({ has: page.getByRole('rowheader', { name }) });
    await expect(line('diary_dated_2027-2031_sage.pdf')).toContainText('2027~2031년 (시작·끝 월은 파일 이름에 없음)');
    await expect(line('diary_dated_2027-2031_sage.pdf')).toContainText('연도 범위만으로는 정확한 개월 수를 알 수 없어 기간을 비워 둠');
    await expect(line('diary_dated_2027-2031_sage.pdf').getByRole('img', { name: '표지 미리보기: diary_dated_2027-2031_sage.png' })).toBeVisible();
    await expect(line('diary_undated_5y_sage.pdf')).toContainText('60개월');
    await expect(line('handwriting_month-01.pdf')).toContainText('1월호 (연도 없음)');
    await expect(line('handwriting_month-01.pdf')).toContainText('다른 파일과 같은 분류·정보로 제안됨');
    await expect(line('bimoji-monthly-01.pdf')).toContainText('다른 파일과 같은 분류·정보로 제안됨');
    await expect(line('다이어리_날짜있음_2027-01_2027-06_오트밀.pdf')).toContainText('2027년 1월 ~ 2027년 6월');
    expect((await mockState()).shop.categories.map((c: { next_number: number }) => c.next_number)).toEqual([1, 1, 1]);
    await page.screenshot({ path: info.outputPath('studio-bulk-analysis-1440.png'), fullPage: true });

    await page.getByRole('button', { name: '분석 결과로 상품 행 만들기' }).click();
    await expect(page.getByRole('region', { name: '파일 맞추기' })).toContainText(/PDF 연결\s*5 \/ 5/);
    await page.getByRole('button', { name: '검토하기' }).click();
    const item = (n: number) => page.getByRole('listitem', { name: `상품 ${n}` });
    const edit = async (n: number) => { const open = item(n).getByRole('button', { name: /^(수정|문제 보기)$/ }); if (await open.count()) await open.click(); };
    await expect(page.getByRole('listitem', { name: /^상품 \d+$/ })).toHaveCount(5);
    // Rows are compact summaries grouped by category (and diary duration); each editor opens on request.
    await expect(page.getByRole('list', { name: /^다이어리/ }).first().getByRole('listitem', { name: '상품 1' })).toBeVisible(); // grouped by category
    await expect(item(1)).toContainText('2027–2031년');
    for (const n of [1, 3, 4, 5]) await edit(n);
    // Row 1: suggested values filled, with the reason the duration stays blank; mappings unconfirmed.
    await expect(item(1).getByLabel('분류')).toHaveValue('diary');
    await expect(item(1).getByLabel('날짜')).toHaveValue('dated');
    await expect(item(1).getByLabel('시작 연도')).toHaveValue('2027');
    await expect(item(1).getByLabel('끝 연도')).toHaveValue('2031');
    await expect(item(1).getByLabel('기간(개월)')).toHaveValue('');
    await expect(item(1).getByLabel('색상')).toHaveValue('sage');
    // The file-name evidence is a separate disclosure inside the open editor.
    await item(1).getByText('근거: 파일 이름 분석·CSV').click();
    await expect(item(1).getByRole('group', { name: '파일 이름 제안' })).toContainText('확인 필요: 연도 범위만으로는');
    await expect(item(1).getByLabel('제안된 PDF 연결 확인')).toBeVisible();
    await expect(item(1).getByLabel('제안된 표지 연결 확인')).toBeVisible();
    await expect(item(1).getByRole('img', { name: '표지 미리보기: diary_dated_2027-2031_sage.png' })).toBeVisible();
    await expect(item(3).getByLabel('월호(월)')).toHaveValue('1');
    await expect(item(3).getByLabel('연도', { exact: true })).toHaveValue(''); // never inferred
    await expect(item(5).getByLabel('시작 월')).toHaveValue('1');
    await expect(item(5).getByLabel('끝 월')).toHaveValue('6');
    await expect(item(5).getByLabel('색상')).toHaveValue('오트밀');
    // The duplicate issue row is removed by the operator.
    await item(4).getByRole('button', { name: '이 행 빼기' }).click();
    await edit(2);
    await expect(page.getByRole('listitem', { name: /^상품 \d+$/ })).toHaveCount(4);

    // A manual value wins over re-applying the file name, and the difference is shown.
    await item(1).getByLabel('색상').fill('세이지 그린');
    await item(1).getByLabel('끝 연도').fill('2028');
    await item(1).getByRole('button', { name: '파일 이름 다시 적용' }).click();
    await expect(item(1).getByLabel('색상')).toHaveValue('세이지 그린');
    await expect(item(1).getByLabel('끝 연도')).toHaveValue('2028');
    await expect(item(1).getByRole('list', { name: '직접 입력한 값 유지' })).toContainText('직접 입력한 색상 ‘세이지 그린’ 유지 (파일 이름 제안: sage)');
    // A duration that contradicts the range is refused in review (and again by the server and database).
    await item(4).getByLabel('기간(개월)').fill('12'); // row 5 became row 4 after the removal
    for (const [n, title] of [[1, '합성 다이어리 2027-2028'], [2, '합성 만년 다이어리'], [3, '합성 1월호'], [4, '합성 상반기 다이어리']] as const) await item(n).getByLabel('제목').fill(title);
    const review = page.locator('section[aria-labelledby="bulk-review"]');
    await expect(review).toContainText('PDF 연결 확인 필요');
    await expect(review).toContainText('표지 연결 확인 필요');
    await expect(review).toContainText('기간 12개월이 날짜 범위(6개월)와 다름');
    // Filters show exactly the rows they name.
    await page.getByRole('button', { name: /^저장 불가 \d+$/ }).click();
    const blockedRows = await page.getByRole('listitem', { name: /^상품 \d+$/ }).count();
    await expect(page.getByRole('button', { name: `저장 불가 ${blockedRows}`, exact: true })).toBeVisible();
    await page.getByRole('button', { name: /^전체 4$/ }).click();
    await expect(page.getByLabel(/표의 최종 값과 파일 연결을 모두 확인했습니다/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: '준비 중 상태로 저장' })).toBeDisabled();

    // Confirm every suggested mapping; fix the duration; confirm the batch. Row 2's answer is lost once.
    // Each confirmation removes its prompt (the mapping is then the operator's).
    for (const n of [1, 2, 3, 4]) { await item(n).getByLabel('제안된 PDF 연결 확인').click(); await expect(item(n).getByLabel('제안된 PDF 연결 확인')).toHaveCount(0); }
    for (const n of [1, 2]) { await item(n).getByLabel('제안된 표지 연결 확인').click(); await expect(item(n).getByLabel('제안된 표지 연결 확인')).toHaveCount(0); }
    await item(4).getByLabel('기간(개월)').fill('6');
    await item(4).getByLabel('가격(원)').fill('3,000');
    await item(4).getByLabel('소개').fill('TEST ONLY 상반기 다이어리 소개');
    await control({ shop: { loseCreate: ['합성 만년 다이어리'] } });
    await expect(page.getByRole('listitem', { name: /^상품 \d+$/ }).getByText('✓ 초안 저장 가능')).toHaveCount(4);
    await page.screenshot({ path: info.outputPath('studio-bulk-filename-review-1440.png'), fullPage: true });
    await page.getByLabel(/표의 최종 값과 파일 연결을 모두 확인했습니다/).check();
    await page.getByRole('button', { name: '준비 중 상태로 저장' }).click();
    // Row 2's lost answer is resolved from the server's state within the run: nothing is created twice.
    await expect(page.getByRole('heading', { name: /모두 등록됨/ })).toBeVisible({ timeout: 30_000 });
    const shop = (await mockState()).shop;
    const bySlug = (slug: string) => shop.shopProducts.find((p: { slug: string }) => p.slug === slug);
    expect(shop.shopProducts.map((p: { slug: string }) => p.slug).sort()).toEqual(['diary-000001', 'diary-000002', 'diary-000003', 'handwriting-000001']);
    expect(shop.categories.find((c: { code: string }) => c.code === 'diary').next_number).toBe(4); // the retry allocated nothing
    expect(shop.shopProducts.every((p: { status: string }) => p.status === 'draft')).toBe(true);
    const one = bySlug('diary-000001');
    expect([one.dated, one.year_from, one.year_to, one.duration_months, one.colour, one.month_from]).toEqual([true, 2027, 2028, null, '세이지 그린', null]);
    expect([bySlug('diary-000002').dated, bySlug('diary-000002').duration_months, bySlug('diary-000002').colour]).toEqual([false, 60, 'sage']);
    expect([bySlug('handwriting-000001').issue_month, bySlug('handwriting-000001').issue_year]).toEqual([1, null]);
    const half = bySlug('diary-000003');
    expect([half.year_from, half.month_from, half.year_to, half.month_to, half.duration_months, half.colour]).toEqual([2027, 1, 2027, 6, 6, '오트밀']);

    // Studio filters by category, date format, year and colour. A synthetic cover and verified file (TEST ONLY) make row 4 publishable later.
    await control({ shop: { patchProduct: { slug: 'diary-000003', cover_path: '/covers/bimoji-monthly-02.jpg', verified: true,
      asset: { id: '2c2c2c2c-0000-4000-8000-00000000c00a', object_path: 'test/synthetic.pdf', byte_length: 1, sha256: 'b'.repeat(64) } } } });
    await page.goto('/studio/products?category=diary&format=dated');
    await expect(page.getByRole('row').filter({ hasText: '합성 만년 다이어리' })).toHaveCount(0);
    await expect(page.getByRole('row').filter({ hasText: '합성 상반기 다이어리' })).toHaveCount(1);
    await page.goto('/studio/products?colour=sage');
    await expect(page.getByRole('row').filter({ hasText: '합성 만년 다이어리' })).toHaveCount(1);
    await expect(page.getByRole('row').filter({ hasText: '합성 다이어리 2027-2028' })).toHaveCount(0);
    await page.goto('/studio/products?year=2028');
    await expect(page.getByRole('row').filter({ hasText: '합성 다이어리 2027-2028' })).toHaveCount(1);
    await expect(page.getByRole('row').filter({ hasText: '합성 상반기 다이어리' })).toHaveCount(0);
    // An inconsistent edit in 관리 is stopped in the browser with a field message and a linked summary, keeping the typed
    // value (the server action and the database apply the same rule; see the unit and database tests).
    await page.goto('/studio/products?category=diary');
    const rowHalf = page.getByRole('row').filter({ hasText: '합성 상반기 다이어리' });
    const drawerHalf = await openDrawer(rowHalf);
    await drawerHalf.getByLabel('기간(개월)').fill('9');
    await drawerHalf.getByRole('button', { name: '정보 저장' }).click();
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('기간(개월): 기간 9개월이 날짜 범위(6개월)와 다름.');
    await expect(drawerHalf.getByLabel('기간(개월)')).toHaveValue('9');
    await page.getByRole('dialog').getByRole('alert').getByRole('link', { name: '기간(개월)' }).click();
    await expect(drawerHalf.getByLabel('기간(개월)')).toBeFocused();
    expect((await mockState()).shop.shopProducts.find((p: { slug: string }) => p.slug === 'diary-000003').duration_months).toBe(6);
    await page.screenshot({ path: info.outputPath('studio-products-filtered-1440.png') }); // viewport: the drawer is open
    // The refused value is an unsaved edit: closing asks first, discarding closes.
    await drawerHalf.getByRole('button', { name: '닫기' }).click();
    await page.getByRole('dialog').getByRole('button', { name: '변경 버리고 닫기' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Publishing remains a separate step; customers can filter diaries by format, year and colour.
    await page.goto('/studio/products?category=diary');
    const drawerPublish = await openDrawer(page.getByRole('row').filter({ hasText: '합성 상반기 다이어리' }), '공개 설정');
    await drawerPublish.getByRole('button', { name: '공개로 변경' }).click();
    await expect.poll(async () => (await mockState()).shop.shopProducts.find((p: { slug: string }) => p.slug === 'diary-000003').status).toBe('published');
    await page.goto('/diaries');
    const filters = page.getByRole('navigation', { name: '다이어리 고르기' });
    await expect(filters.getByRole('link', { name: '2027년' })).toBeVisible();
    await expect(filters.getByRole('link', { name: '날짜형' })).toBeVisible();
    await expect(filters.getByRole('link', { name: '만년형' })).toHaveCount(0); // only options published diaries have
    await filters.getByRole('link', { name: '오트밀' }).click();
    await expect(page).toHaveURL(/colour=/);
    await expect(page.getByRole('link', { name: /합성 상반기 다이어리/ })).toBeVisible();
    await page.goto('/diaries?format=undated');
    await expect(page.getByText('고른 조건에 맞는 다이어리가 없습니다')).toBeVisible();
    await page.goto('/diaries?format=dated&colour=%EC%98%A4%ED%8A%B8%EB%B0%80');
    await expect(page.getByRole('link', { name: /합성 상반기 다이어리/ })).toBeVisible();
    await page.goto('/products/diary-000003');
    await expect(page.getByText('날짜형 · 2027년 1월–6월')).toBeVisible();
    await expect(page.getByText('6개월 분량')).toBeVisible();
    for (const viewport of [{ width: 360, height: 740 }]) {
      await page.setViewportSize(viewport);
      await page.goto('/diaries');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      await page.screenshot({ path: info.outputPath('diaries-filters-360.png'), fullPage: true });
      await page.goto('/studio/products/bulk');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    }
    await context.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('PRODUCT-04: CSV import fills editable preview rows; files link by exact name in either order; edits are not replaced silently; nothing is reserved before saving; retry does not duplicate (local mock)', async ({ browser }, info) => {
  test.setTimeout(150_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two', product: false } });
  const pdf = (name: string) => ({ name, mimeType: 'application/pdf', buffer: Buffer.concat([Buffer.from('%PDF-1.4\n% TEST ONLY synthetic\n'), Buffer.alloc(1024, 7)]) });
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cfc0f01f0005000201e221bc330000000049454e44ae426082', 'hex');
  const cover = (name: string) => ({ name, mimeType: 'image/png', buffer: png });
  // Synthetic CSV with the registration manifest's header (BOM, CRLF, quoted multiline descriptions). File names follow the real pattern.
  const header = 'pdf_file,source_path,cover_file,category,duration_months,duration_label,dated,year_from,year_to,month_from,month_to,colour,colour_label,title,description,price_krw,price_status,cover_record_period,notes';
  const dated = 'coconenne_1year_dated_2027_photo_sage';
  const aqua = 'coconenne_6month_undated_photo_aqua_2027';
  const rows = (title: string) => [
    `${dated}.pdf,/nonexistent/${dated}.pdf,${dated}.png,diary,12,1년,dated,2027,2027,1,12,sage,세이지,"${title}","TEST ONLY 첫 줄, 쉼표\r\n둘째 줄",,가격 확인 필요,2027.01.01 - 2027.12.31,`,
    `${aqua}.pdf,https://example.invalid/${aqua}.pdf,${aqua}.png,diary,6,6개월,undated,,,,,aqua_2027,아쿠아 2027,TEST ONLY 6개월 아쿠아,"<b>TEST ONLY</b> 소개",1500,,,aqua_2027는 색상 이름`,
    'coconenne_2year_dated_2027_2028_photo_oatmeal.pdf,,x.png,planner,24,2년,dated,2027,2028,,,oatmeal,오트밀,잘못된 분류,소개,,,,',
  ];
  const csvFile = (title: string) => ({ name: 'TEST-manifest.csv', mimeType: 'text/csv', buffer: Buffer.from(`﻿${[header, ...rows(title)].join('\r\n')}\r\n`, 'utf8') });
  try {
    const { context, page } = await operatorPage(browser, app, '/studio/products/bulk');
    await page.goto('/studio/products/bulk');
    // 1. CSV first: two preview rows; the bad row is reported with its line and not imported; files are missing.
    await page.getByLabel('CSV 불러오기').setInputFiles(csvFile('TEST ONLY 1년 세이지'));
    const summary = page.getByRole('region', { name: '파일 맞추기' });
    // A partial import is stated plainly; the excluded line stays listed with its reason and must be acknowledged.
    const excluded = summary.getByRole('group', { name: '제외된 CSV 행' });
    await expect(excluded).toContainText('TEST-manifest.csv: 3행 가운데 2행을 가져왔고, 1행은 제외했습니다.');
    await expect(excluded).toContainText('5행: 알 수 없는 분류 ‘planner’');
    await expect(summary).toContainText(/CSV 행\s*2 \/ 3\s*가져옴 · 1행 제외/);
    await expect(summary).toContainText(`CSV가 이름을 적었지만 아직 고르지 않은 파일: ${dated}.pdf, ${aqua}.pdf`);
    await expect(summary).toContainText(/PDF 연결\s*0 \/ 2\s*2개 아직 고르지 않음/);
    // Parser details are collapsed.
    await expect(summary.getByText('참고용 열(가져오지 않음): source_path')).toBeHidden();
    await summary.getByText('CSV 읽기 세부 정보').click();
    await expect(summary).toContainText('참고용 열(가져오지 않음): source_path');
    await expect(summary).toContainText('새 행 2 · 바뀐 행 0 · 그대로 0');
    const ack = page.getByLabel('제외된 1행은 이번 묶음에 넣지 않는 것을 확인했습니다');
    await expect(page.getByRole('button', { name: '검토하기' })).toBeDisabled();
    await ack.check();
    await page.getByRole('button', { name: '검토하기' }).click();
    const item = (n: number) => page.getByRole('listitem', { name: `상품 ${n}` });
    await expect(page.getByRole('listitem', { name: /^상품 \d+$/ })).toHaveCount(2);
    // Compact rows show the full established range and the colour name; aqua_2027 stays a colour.
    await expect(item(1)).toContainText(/1년\s*2027\.01–2027\.12\s*세이지/);
    await expect(item(2)).toContainText(/6개월\s*날짜 없음\s*아쿠아 2027/);
    await expect(item(1).getByText('판매 전 가격 입력')).toBeVisible();
    for (const n of [1, 2]) await item(n).getByRole('button', { name: /^(수정|문제 보기)$/ }).click();
    await expect(item(1).getByLabel('제목')).toHaveValue('TEST ONLY 1년 세이지');
    await expect(item(1).getByLabel('소개')).toHaveValue('TEST ONLY 첫 줄, 쉼표\n둘째 줄');
    await expect(item(1).getByLabel('가격(원)')).toHaveValue(''); // blank stays unset
    await expect(item(1).getByLabel('시작 월')).toHaveValue('1');
    await expect(item(1).getByLabel('끝 월')).toHaveValue('12');
    await expect(item(2).getByLabel('색상')).toHaveValue('aqua_2027');
    await expect(item(2).getByLabel('날짜')).toHaveValue('undated');
    await expect(item(2).getByLabel('시작 연도')).toHaveValue('');
    await expect(item(2).getByLabel('소개')).toHaveValue('<b>TEST ONLY</b> 소개'); // plain text, never markup
    for (const n of [1, 2]) await item(n).getByText('근거: 파일 이름 분석·CSV').click();
    await expect(item(1).getByRole('group', { name: 'CSV 가져오기' })).toContainText('CSV 2행');
    await expect(item(2).getByRole('group', { name: 'CSV 가져오기' })).toContainText('CSV 4행'); // line 2's description spans lines 2–3
    const review = page.locator('section[aria-labelledby="bulk-review"]');
    await expect(review).toContainText(`CSV의 PDF ‘${dated}.pdf’를 아직 고르지 않음`);
    await expect(page.getByRole('button', { name: '준비 중 상태로 저장' })).toBeDisabled();

    // 2. Then the files (back in A): linked only by exactly the same name, unconfirmed; an extra file is reported, not linked.
    await page.getByRole('button', { name: /^A\. 파일 준비(?!로)/ }).click();
    await page.getByLabel('PDF 여러 개').setInputFiles([pdf(`${aqua}.pdf`), pdf(`${dated}.pdf`), pdf('TEST-extra.pdf')]);
    await page.getByLabel('표지 이미지 여러 개').setInputFiles([cover(`${dated}.png`), cover(`${aqua}.png`)]);
    await expect(summary).toContainText(/PDF 연결\s*2 \/ 2\s*선택 3개/);
    await expect(summary).toContainText('어느 행에도 쓰이지 않은 선택 파일 1개: TEST-extra.pdf');
    await page.getByRole('button', { name: '검토하기' }).click();
    await expect(item(1).getByLabel('PDF', { exact: true })).toHaveValue(new RegExp(`${dated}\\.pdf`));
    await expect(item(2).getByLabel('PDF', { exact: true })).toHaveValue(new RegExp(`${aqua}\\.pdf`));
    await expect(item(1).getByLabel('제안된 PDF 연결 확인')).toBeVisible();
    // The CSV value is kept over the file-name suggestion (which has no months).
    await expect(item(1).getByLabel('시작 월')).toHaveValue('1');

    // 3. An operator edit survives a re-import of a changed CSV; the difference is offered, not applied; no new rows.
    await item(1).getByLabel('제목').fill('내가 고친 제목');
    await page.getByRole('button', { name: /^A\. 파일 준비(?!로)/ }).click();
    await page.getByLabel('CSV 불러오기').setInputFiles(csvFile('TEST ONLY 1년 세이지 (수정)'));
    await expect(ack).not.toBeChecked(); // a new import asks again
    await expect(summary).toContainText('새 행 0 · 바뀐 행 1 · 그대로 1');
    await expect(summary).toContainText(/해결할 충돌\s*1\s*CSV와 다른 입력 1/);
    await ack.check();
    await page.getByRole('button', { name: '검토하기' }).click();
    await expect(page.getByRole('listitem', { name: /^상품 \d+$/ })).toHaveCount(2);
    await expect(item(1).getByLabel('제목')).toHaveValue('내가 고친 제목');
    await expect(item(1).getByRole('group', { name: '직접 입력과 다른 CSV 값' })).toContainText('제목: 직접 입력 ‘내가 고친 제목’ · CSV ‘TEST ONLY 1년 세이지 (수정)’');
    await expect(review).toContainText('CSV와 다른 직접 입력 1개');
    await page.screenshot({ path: info.outputPath('studio-csv-import-1440.png'), fullPage: true });
    await item(1).getByRole('button', { name: 'CSV 값으로 바꾸기' }).click();
    await expect(item(1).getByLabel('제목')).toHaveValue('TEST ONLY 1년 세이지 (수정)');
    // Same CSV once more: nothing changes.
    await page.getByRole('button', { name: /^A\. 파일 준비(?!로)/ }).click();
    await page.getByLabel('CSV 불러오기').setInputFiles(csvFile('TEST ONLY 1년 세이지 (수정)'));
    await expect(summary).toContainText('새 행 0 · 바뀐 행 0 · 그대로 2');
    await ack.check();

    // 4. Confirm exact-name links in one step; nothing has been reserved yet; save with one lost answer, then retry.
    await summary.getByRole('button', { name: /이름이 정확히 같은 연결 모두 확인 \(2개 행\)/ }).click();
    await expect(page.getByLabel('제안된 PDF 연결 확인')).toHaveCount(0);
    await expect(page.getByLabel('제안된 표지 연결 확인')).toHaveCount(0);
    expect((await mockState()).shop.categories.map((c: { next_number: number }) => c.next_number)).toEqual([1, 1, 1]);
    expect((await mockState()).shop.shopProducts).toHaveLength(0);
    await control({ shop: { loseCreate: ['TEST ONLY 6개월 아쿠아'] } });
    await page.setViewportSize({ width: 360, height: 800 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.screenshot({ path: info.outputPath('studio-bulk-files-360.png'), fullPage: true });
    await summary.screenshot({ path: info.outputPath('studio-csv-summary-360.png') });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: '검토하기' }).click();
    await expect(page.getByRole('listitem', { name: /^상품 \d+$/ }).getByText('✓ 초안 저장 가능')).toHaveCount(2);
    await page.setViewportSize({ width: 360, height: 800 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.screenshot({ path: info.outputPath("studio-bulk-review-360.png"), fullPage: true });
    await item(1).screenshot({ path: info.outputPath('studio-csv-row-360.png') });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByLabel(/표의 최종 값과 파일 연결을 모두 확인했습니다/).check();
    await page.getByRole('button', { name: '준비 중 상태로 저장' }).click();
    await expect(page.getByRole('heading', { name: /모두 등록됨/ })).toBeVisible({ timeout: 30_000 });
    const shop = (await mockState()).shop;
    expect(shop.shopProducts.map((p: { slug: string }) => p.slug).sort()).toEqual(['diary-000001', 'diary-000002']);
    expect(shop.categories.find((c: { code: string }) => c.code === 'diary').next_number).toBe(3);
    expect(shop.shopProducts.every((p: { status: string }) => p.status === 'draft')).toBe(true);
    const byTitle = (title: string) => shop.shopProducts.find((p: { title: string }) => p.title === title);
    const one = byTitle('TEST ONLY 1년 세이지 (수정)');
    expect([one.dated, one.year_from, one.month_from, one.year_to, one.month_to, one.duration_months, one.colour, one.price_krw ?? null]).toEqual([true, 2027, 1, 2027, 12, 12, 'sage', null]);
    expect(one.description).toBe('TEST ONLY 첫 줄, 쉼표\n둘째 줄');
    const two = byTitle('TEST ONLY 6개월 아쿠아');
    expect([two.dated, two.year_from, two.year_to, two.duration_months, two.colour]).toEqual([false, null, null, 6, 'aqua_2027']);
    await context.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('PRODUCT-05: PDFs and covers accumulate folder by folder for a 55-row CSV; repeats are skipped, same-name files flagged, removals explained and confirmations reset; cancel changes nothing (local mock)', async ({ browser }, info) => {
  test.setTimeout(240_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two', product: false } });
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cfc0f01f0005000201e221bc330000000049454e44ae426082', 'hex');
  // Synthetic files in 11 folders laid out like the owner's (TEST ONLY content; real names' pattern).
  const colours = ['sage', 'oatmeal', 'dusty_blue', 'rose_beige', 'aqua_2027'];
  type Edition = { name: string; months: number; dated: boolean; from?: number; to?: number };
  const folders: { dir: string; editions: Edition[] }[] = [{ dir: '6개월', editions: colours.map((c) => ({ name: `coconenne_6month_undated_photo_${c}`, months: 6, dated: false })) }];
  for (let y = 1; y <= 5; y += 1) {
    const to = 2026 + y;
    const years = y === 1 ? '2027' : `2027_${to}`;
    folders.push({ dir: `${y}년/coconenne_${y}year_${years}_dated_5colors`, editions: colours.map((c) => ({ name: `coconenne_${y}year_dated_${years}_photo_${c}`, months: y * 12, dated: true, from: 2027, to })) });
    folders.push({ dir: `${y}년/coconenne_${y}year_undated_5colors`, editions: colours.map((c) => ({ name: `coconenne_${y}year_undated_photo_${c}`, months: y * 12, dated: false })) });
  }
  const all = folders.flatMap((folder) => folder.editions);
  expect(all).toHaveLength(55);
  const root = info.outputPath('diary-files');
  const write = (path: string, body: Buffer) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, body); return path; };
  const pdfBody = (name: string) => Buffer.from(`%PDF-1.4\n% TEST ONLY synthetic ${name}\n`);
  const folderFiles = folders.map((folder) => folder.editions.map((e) => write(join(root, folder.dir, `${e.name}.pdf`), pdfBody(e.name))));
  const coverFiles = all.map((e) => write(join(root, '상품표지', `${e.name}.png`), png));
  const header = 'pdf_file,cover_file,category,duration_months,dated,year_from,year_to,month_from,month_to,colour,title,description,price_krw';
  const csv = [header, ...all.map((e) => [`${e.name}.pdf`, `${e.name}.png`, 'diary', e.months, e.dated ? 'dated' : 'undated', e.from ?? '', e.to ?? '',
    e.dated ? 1 : '', e.dated ? 12 : '', e.name.split('_photo_')[1], `TEST ONLY ${e.name}`, `"TEST ONLY 첫 줄\r\n${e.name}"`, ''].join(','))].join('\r\n') + '\r\n';
  const csvPath = write(join(root, '상품표지', 'TEST-manifest.csv'), Buffer.from(`﻿${csv}`, 'utf8'));
  try {
    const { context, page } = await operatorPage(browser, app, '/studio/products/bulk');
    await page.goto('/studio/products/bulk');
    const pdfInput = page.getByLabel('PDF 여러 개');
    const status = page.getByRole('status').filter({ hasText: /를 더했습니다|선택에서 뺐습니다/ });
    const item = (n: number) => page.getByRole('listitem', { name: `상품 ${n}`, exact: true });
    const sage6 = 'coconenne_6month_undated_photo_sage';
    const toA = () => page.getByRole('button', { name: /^A\. 파일 준비(?!로)/ }).click();
    const toB = () => page.getByRole('button', { name: /^B\. 검토·수정/ }).click();
    const edit = async (n: number) => { const open = item(n).getByRole('button', { name: /^(수정|문제 보기)$/ }); if (await open.count()) await open.click(); };
    // Files first (one folder), then the CSV; one row edited and its link confirmed by hand.
    await pdfInput.setInputFiles(folderFiles[0]);
    await expect(status).toHaveText('PDF 5개를 더했습니다 (모두 5개).');
    await page.getByLabel('CSV 불러오기').setInputFiles(csvPath);
    const summary = page.getByRole('region', { name: '파일 맞추기' });
    const pdfTally = (n: number) => new RegExp(`PDF 연결\\s*${n} / 55`);
    const coverTally = (n: number) => new RegExp(`표지 연결\\s*${n} / 55`);
    await expect(summary).toContainText('TEST-manifest.csv: 55행을 모두 가져왔습니다.');
    await expect(summary).toContainText(/CSV 행\s*55 \/ 55\s*모두 가져옴/);
    await expect(summary).toContainText(pdfTally(5));
    await expect(summary).toContainText('50개 아직 고르지 않음');
    await toB();
    await expect(page.getByRole('listitem', { name: /^상품 \d+$/ })).toHaveCount(55);
    await edit(1);
    await expect(item(1).getByLabel('PDF', { exact: true })).toHaveValue(new RegExp(`${sage6}\\.pdf`));
    await item(1).getByLabel('제목').fill('내가 고친 제목');
    await item(1).getByLabel('제안된 PDF 연결 확인').click();
    await expect(item(1).getByLabel('제안된 PDF 연결 확인')).toHaveCount(0);
    // The other ten folders, one at a time: everything accumulates; the edit and the confirmation stay.
    await toA();
    for (const files of folderFiles.slice(1)) await pdfInput.setInputFiles(files);
    await expect(status).toHaveText('PDF 5개를 더했습니다 (모두 55개).');
    await expect(summary).toContainText(pdfTally(55));
    await toB();
    await expect(page.getByRole('listitem', { name: /^상품 \d+$/ })).toHaveCount(55);
    await expect(item(1).getByLabel('제목')).toHaveValue('내가 고친 제목');
    await expect(item(1).getByLabel('제안된 PDF 연결 확인')).toHaveCount(0);
    await edit(55);
    await expect(item(55).getByLabel('PDF', { exact: true })).toHaveValue(/coconenne_5year_undated_photo_aqua_2027\.pdf/);
    // The same folder again: nothing is added twice.
    await toA();
    await pdfInput.setInputFiles(folderFiles[0]);
    await expect(status).toHaveText('PDF 0개를 더했습니다 (모두 55개). 이미 고른 같은 파일 5개는 다시 넣지 않았습니다.');
    // A cancelled picker changes nothing.
    await pdfInput.setInputFiles([]);
    await expect(page.getByText(/^선택한 파일 보기·빼기\s*PDF 55개 · 표지 0개/)).toBeVisible();
    await expect(status).toHaveText(/이미 고른 같은 파일 5개/);
    // A different file with the same name (another folder): added, flagged, and the row's confirmation is reset.
    const impostor = write(join(root, 'elsewhere', `${sage6}.pdf`), Buffer.from('%PDF-1.4\n% TEST ONLY a different file with the same name\n'));
    await pdfInput.setInputFiles(impostor);
    await expect(status).toContainText(`이름이 같은 다른 파일이 있습니다: ${sage6}.pdf`);
    await expect(summary).toContainText(/해결할 충돌\s*1\s*같은 이름 1/);
    await toB();
    await expect(item(1).getByLabel('제안된 PDF 연결 확인')).toBeVisible();
    const review = page.locator('section[aria-labelledby="bulk-review"]');
    await expect(review).toContainText('이름이 같은 다른 PDF가 함께 선택됨: 하나를 빼야 함');
    // Remove the extra file from the list (not linked: removed at once).
    await toA();
    await page.getByText(/선택한 파일 보기·빼기/).click();
    const pdfList = page.getByRole('list', { name: '선택한 PDF' });
    // The list is bounded (15 per page); search finds both same-name files, each flagged.
    await expect(pdfList.locator('> li')).toHaveCount(15);
    await page.getByLabel('PDF 파일 이름 검색').fill(sage6);
    await expect(pdfList.getByText('이름이 같은 다른 파일')).toHaveCount(2);
    await pdfList.getByRole('button', { name: `PDF ${sage6}.pdf 빼기` }).nth(1).click();
    await expect(status).toHaveText('PDF 1개를 선택에서 뺐습니다.');
    await expect(pdfList.getByText('이름이 같은 다른 파일')).toHaveCount(0);
    // Removing a linked file says which rows lose their link; cancel keeps it, confirming unlinks it.
    await pdfList.getByRole('button', { name: `PDF ${sage6}.pdf 빼기` }).click();
    const ask = page.getByRole('alertdialog', { name: '파일 빼기 확인' });
    await expect(ask).toContainText('PDF 1개를 빼면 상품 1개의 PDF 연결이 풀립니다');
    await expect(ask).toContainText('상품 1. 내가 고친 제목');
    await ask.getByRole('button', { name: '취소' }).click();
    await expect(summary).toContainText(pdfTally(55));
    await pdfList.getByRole('button', { name: `PDF ${sage6}.pdf 빼기` }).click();
    await ask.getByRole('button', { name: '빼기' }).click();
    await expect(summary).toContainText(pdfTally(54));
    await expect(summary).toContainText(`CSV가 이름을 적었지만 아직 고르지 않은 파일: ${sage6}.pdf`);
    await toB();
    await expect(item(1).getByLabel('PDF', { exact: true })).toHaveValue('선택 안 함');
    await expect(item(1).getByLabel('제목')).toHaveValue('내가 고친 제목');
    await expect(review).toContainText(`CSV의 PDF ‘${sage6}.pdf’를 아직 고르지 않음`);
    // Picking that folder again brings back only the missing file; it links unconfirmed.
    await toA();
    await pdfInput.setInputFiles(folderFiles[0]);
    await expect(status).toHaveText('PDF 1개를 더했습니다 (모두 55개). 이미 고른 같은 파일 4개는 다시 넣지 않았습니다.');
    await toB();
    await expect(item(1).getByLabel('제안된 PDF 연결 확인')).toBeVisible();
    await toA();
    // Covers in one pick, then clear them (rows named), then pick again; confirm the exact links; review: all 55 ready.
    const coverInput = page.getByLabel('표지 이미지 여러 개');
    await coverInput.setInputFiles(coverFiles);
    await expect(summary).toContainText(coverTally(55));
    if (!(await page.getByRole('group', { name: '파일 종류' }).isVisible())) await page.getByText(/선택한 파일 보기·빼기/).click();
    await page.getByRole('group', { name: '파일 종류' }).getByRole('button', { name: '표지 55' }).click();
    await page.getByRole('button', { name: '표지 선택 모두 비우기' }).click();
    await expect(ask).toContainText('표지 55개를 빼면 상품 55개의 표지 연결이 풀립니다');
    await expect(ask).toContainText('외 47개'); // the first eight are named
    await ask.getByRole('button', { name: '빼기' }).click();
    await expect(page.getByText(/^선택한 파일 보기·빼기\s*PDF 55개 · 표지 0개/)).toBeVisible();
    await expect(summary).toContainText(coverTally(0));
    await coverInput.setInputFiles(coverFiles);
    await summary.getByRole('button', { name: /이름이 정확히 같은 연결 모두 확인 \(55개 행\)/ }).click();
    await expect(summary).toContainText(pdfTally(55));
    await expect(summary).toContainText(coverTally(55));
    await expect(summary).toContainText(/확인할 연결\s*0\s*모두 확인함/);
    await page.getByRole('button', { name: '검토하기' }).click();
    // Blank prices: every row can be saved as a draft; the price is a sale warning only.
    await expect(page.getByRole('listitem', { name: /^상품 \d+$/ }).getByText('✓ 초안 저장 가능')).toHaveCount(55);
    await expect(page.getByRole('button', { name: '가격 없음 55', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^저장 불가 0$/ })).toBeVisible();
    await expect(page.getByLabel(/표의 최종 값과 파일 연결을 모두 확인했습니다/)).toBeVisible();
    const shop = (await mockState()).shop;
    expect(shop.categories.map((c: { next_number: number }) => c.next_number)).toEqual([1, 1, 1]); // nothing reserved
    expect(shop.shopProducts).toHaveLength(0);
    await page.screenshot({ path: info.outputPath('studio-bulk-55-ready-1440.png') });
    await page.setViewportSize({ width: 360, height: 800 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.screenshot({ path: info.outputPath('studio-bulk-55-review-360.png') });
    await toA();
    await page.getByText(/선택한 파일 보기·빼기/).click();
    await page.locator('details').filter({ hasText: '선택한 파일 보기·빼기' }).screenshot({ path: info.outputPath('studio-selected-files-360.png') });
    await page.setViewportSize({ width: 1440, height: 900 });

    // Draft registration of all 55 with blank prices. Uploads are slowed so the progress can be observed.
    await control({ shop: { putDelayMs: 60 } });
    await toB();
    await expect(page.getByText('저장해도 공개되지 않고 고객에게 보이지 않습니다')).toBeVisible();
    await page.getByLabel(/표의 최종 값과 파일 연결을 모두 확인했습니다/).check();
    await page.getByRole('button', { name: '준비 중 상태로 저장' }).click();
    const run = page.getByRole('region', { name: /C\. 등록 진행·결과/ });
    const progress = run.getByRole('group', { name: '진행 상황' });
    await expect(run.getByText(/^지금 처리 중 · \d+번째$/)).toBeVisible({ timeout: 30_000 });
    await expect(progress).toContainText('진행 중 1');
    await expect(progress).toContainText('모두 55개');
    // Counts always add up; the percentage counts completed products only.
    const sums = (await progress.innerText()).match(/(?:완료|진행 중|실패|결과 확인 필요|대기) (\d+)/g)!.map((t) => Number(t.split(' ').pop()));
    expect(sums).toHaveLength(5);
    expect(sums.reduce((a, b) => a + b, 0)).toBe(55);
    await expect(run.getByText(/^상품 완료 \d+%/)).toBeVisible();
    await page.screenshot({ path: info.outputPath('studio-bulk-55-running-1440.png') });
    await page.setViewportSize({ width: 360, height: 800 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.screenshot({ path: info.outputPath('studio-bulk-55-running-360.png') });
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(run.getByRole('heading', { name: /모두 등록됨/ })).toBeVisible({ timeout: 120_000 });
    await expect(progress).toContainText(runCounts(55, 0, 0, 0, 55));
    await expect(run.getByText(/^상품 완료 100%/)).toBeVisible();
    const done = (await mockState()).shop;
    expect(done.shopProducts).toHaveLength(55);
    expect(done.shopProducts.every((p: { status: string; price_krw: number | null; verified: boolean }) => p.status === 'draft' && p.price_krw == null && p.verified)).toBe(true);
    expect(done.shopProducts.find((p: { title: string }) => p.title === '내가 고친 제목')).toBeTruthy();
    expect(done.batches[0].state).toBe('finished');
    await page.screenshot({ path: info.outputPath('studio-bulk-55-done-1440.png'), fullPage: true });
    await control({ shop: { putDelayMs: 0 } });
    await context.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('PRODUCT-06: a registration batch survives lost answers, a failed verification, stop, reload, expired session and a second tab; publication is explicit and re-checked (local mock)', async ({ browser }, info) => {
  test.setTimeout(240_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two', product: false } });
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cfc0f01f0005000201e221bc330000000049454e44ae426082', 'hex');
  const names = ['coconenne_1year_dated_2027_photo_sage', 'coconenne_1year_dated_2027_photo_oatmeal', 'coconenne_2year_dated_2027_2028_photo_sage', 'coconenne_6month_undated_photo_aqua_2027'];
  const root = info.outputPath('files');
  const write = (path: string, body: Buffer) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, body); return path; };
  const pdfs = names.map((n) => write(join(root, 'pdf', `${n}.pdf`), Buffer.from(`%PDF-1.4\n% TEST ONLY synthetic ${n}\n`)));
  const covers = names.map((n) => write(join(root, 'covers', `${n}.png`), png));
  // A different file with the right name: never used for the recorded item.
  const wrong = write(join(root, 'wrong', `${names[2]}.pdf`), Buffer.from('%PDF-1.4\n% TEST ONLY not the recorded file\n'));
  const header = 'pdf_file,cover_file,category,duration_months,dated,year_from,year_to,month_from,month_to,colour,title,description,price_krw';
  const meta = [[12, 'dated', 2027, 2027, 1, 12, 'sage'], [12, 'dated', 2027, 2027, 1, 12, 'oatmeal'], [24, 'dated', 2027, 2028, 1, 12, 'sage'], [6, 'undated', '', '', '', '', 'aqua_2027']];
  const csv = [header, ...names.map((n, i) => [`${n}.pdf`, `${n}.png`, 'diary', ...meta[i], `TEST ONLY 묶음 ${i + 1}`, 'TEST ONLY 소개', ''].join(','))].join('\r\n') + '\r\n';
  const csvPath = write(join(root, 'TEST-batch.csv'), Buffer.from(csv, 'utf8'));
  try {
    const { context, page } = await operatorPage(browser, app, '/studio/products/bulk');
    await page.goto('/studio/products/bulk');
    await page.getByLabel('CSV 불러오기').setInputFiles(csvPath);
    await page.getByLabel('PDF 여러 개').setInputFiles(pdfs);
    await page.getByLabel('표지 이미지 여러 개').setInputFiles(covers);
    await page.getByRole('region', { name: '파일 맞추기' }).getByRole('button', { name: /이름이 정확히 같은 연결 모두 확인/ }).click();
    await page.getByRole('button', { name: '검토하기' }).click();
    await expect(page.getByRole('listitem', { name: /^상품 \d+$/ }).getByText('✓ 초안 저장 가능')).toHaveCount(4);
    await page.getByLabel(/표의 최종 값과 파일 연결을 모두 확인했습니다/).check();
    // Product 1: the cover and the PDF registration both succeed but their answers are lost; then its verification
    // record cannot be written. Uploads are slowed so that a stop can be requested while product 2 runs.
    await control({ shop: { faults: [{ name: 'studio_set_product_cover', mode: 'lose' }, { name: 'studio_register_asset', mode: 'lose' }], failVerify: 1, putDelayMs: 700 } });
    await page.getByRole('button', { name: '준비 중 상태로 저장' }).click();
    const run = page.getByRole('region', { name: /C\. 등록 진행·결과/ });
    await expect(run.getByText('지금 처리 중 · 2번째')).toBeVisible({ timeout: 30_000 });
    await run.getByRole('button', { name: '현재 상품 처리 후 중단' }).click();
    await expect(run.getByRole('button', { name: '중단 요청됨' })).toBeDisabled();
    await expect(run.getByRole('status').filter({ hasText: '중단 요청됨.' })).toContainText('지금 상품(2번째)을 마친 뒤 멈추고, 다음 상품은 시작하지 않습니다');
    await expect(run.getByRole('heading', { name: /중단됨/ })).toBeVisible({ timeout: 30_000 });
    // Product 2 finished; 3 and 4 never started. Product 1 failed at the verification step, not earlier.
    await expect(run.getByRole('group', { name: '진행 상황' })).toContainText(runCounts(1, 0, 1, 2, 4));
    await expect(run.getByRole('list', { name: '실패한 상품' })).toContainText(/1\. TEST ONLY 묶음 1\s*서버 검증 단계: /);
    await expect(run.getByLabel('등록 결과 요약')).toContainText('요청대로 멈췄습니다. 1개는 등록된 채로 남고, 2개는 시작하지 않았습니다(실패·확인 필요 1개 별도). 중단은 되돌리기가 아닙니다.');
    let shop = (await mockState()).shop;
    expect(shop.shopProducts.map((p: { slug: string }) => p.slug).sort()).toEqual(['diary-000001', 'diary-000002']);
    expect(shop.requests).toBe(2);
    const one = shop.shopProducts.find((p: { slug: string }) => p.slug === 'diary-000001');
    expect([!!one.cover_path, !!one.asset, one.verified]).toEqual([true, true, false]); // lost answers were resolved, not repeated
    expect(shop.batches[0].state).toBe('stopped');
    expect(shop.batches[0].holder).toBeNull();
    // The error report is plain CSV.
    const [report] = await Promise.all([page.waitForEvent('download'), run.getByRole('button', { name: '오류 보고서 내려받기 (CSV)' }).click()]);
    const reportText = readFileSync(await report.path(), 'utf8');
    expect(reportText.startsWith('﻿"')).toBe(true);
    expect(reportText).toContain('"TEST ONLY 묶음 3"');
    await page.screenshot({ path: info.outputPath('studio-bulk-stopped-1440.png'), fullPage: true });
    await page.setViewportSize({ width: 360, height: 800 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.screenshot({ path: info.outputPath('studio-bulk-stopped-360.png'), fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });

    // Reload: files are gone from the tab; the batch is reached from the page and its record on the server.
    await control({ shop: { putDelayMs: 0 } });
    await page.reload();
    await page.getByRole('link', { name: '등록 묶음에서 확인하고 이어서 하기' }).click();
    await expect(page).toHaveURL(/\/studio\/products\/bulk\/[0-9a-f-]{36}$/);
    const batchUrl = page.url();
    await expect(page.getByRole('group', { name: '묶음 상태' })).toContainText(/상품\s*4\D*등록 완료\s*1\D*끝나지 않음\s*3\D*시리즈 소속\s*0/);
    await expect(page.getByRole('list', { name: '남은 단계' })).toContainText(/1\. TEST ONLY 묶음 1\s*남은 단계: 서버 검증/);
    await expect(page.getByRole('list', { name: '남은 단계' })).toContainText(/3\. TEST ONLY 묶음 3\s*남은 단계: 상품 만들기, 표지 올리기, PDF 올리기/);
    await expect(page.getByText('필요한 파일 4개 중 0개 확인됨')).toBeVisible();
    // A same-named file with different content is refused; the recorded files are accepted.
    await page.getByLabel(/파일 다시 고르기/).setInputFiles([wrong]);
    await expect(page.getByRole('alert').filter({ hasText: '기록과 다른 파일' })).toContainText(`기록과 다른 파일이라 쓰지 않았습니다: ${names[2]}.pdf`);
    await page.getByLabel(/파일 다시 고르기/).setInputFiles([pdfs[2], pdfs[3], covers[2], covers[3], pdfs[0]]);
    await expect(page.getByText('필요한 파일 4개 중 4개 확인됨')).toBeVisible();
    await page.screenshot({ path: info.outputPath('studio-batch-recover-1440.png'), fullPage: true });

    // Expired session: the run pauses with a session message; nothing is created.
    await control({ expireSessions: true });
    await page.getByRole('button', { name: '끝나지 않은 단계 다시 시도' }).click();
    await expect(page.getByRole('heading', { name: /일시 중지됨/ })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('alert').filter({ hasText: '다시 로그인' })).toBeVisible();
    expect((await mockState()).shop.shopProducts).toHaveLength(2);
    await context.close();

    // Re-login in a new window; files chosen again; a second tab is refused while the first runs.
    await control({ resetMfa: true });
    const again = await operatorPage(browser, app, batchUrl.replace(app, ''));
    const tab = again.page;
    await tab.goto(batchUrl);
    await tab.getByLabel(/파일 다시 고르기/).setInputFiles([pdfs[2], pdfs[3], covers[2], covers[3]]);
    await expect(tab.getByText('필요한 파일 4개 중 4개 확인됨')).toBeVisible();
    await control({ shop: { putDelayMs: 900 } });
    await tab.getByRole('button', { name: '끝나지 않은 단계 다시 시도' }).click();
    await expect(tab.getByText(/^지금 처리 중 · /)).toBeVisible({ timeout: 20_000 });
    const second = await again.context.newPage();
    await second.goto(batchUrl);
    await second.getByRole('button', { name: '끝나지 않은 단계 다시 시도' }).click();
    await expect(second.getByRole('alert').filter({ hasText: '다른 탭이나 창에서 이 묶음을 처리하고 있습니다' })).toBeVisible({ timeout: 20_000 });
    await second.close();
    await expect(tab.getByRole('heading', { name: /모두 등록됨/ })).toBeVisible({ timeout: 60_000 });
    await control({ shop: { putDelayMs: 0 } });
    shop = (await mockState()).shop;
    expect(shop.shopProducts.map((p: { slug: string }) => p.slug).sort()).toEqual(['diary-000001', 'diary-000002', 'diary-000003', 'diary-000004']);
    expect(shop.requests).toBe(4);
    expect(shop.shopProducts.every((p: { verified: boolean; status: string }) => p.verified && p.status === 'draft')).toBe(true);
    // Only product 1's PDF was verified again; it was not uploaded twice.
    expect(shop.objects.filter((o: { key: string }) => o.key.startsWith(`paid-workbooks/products/${one.id}/`)).length).toBe(1);

    // Publication: explicit selection, a preview of targets and blockers, and a server re-check per product.
    await tab.reload();
    await expect(tab.getByRole('group', { name: '묶음 상태' })).toContainText(/상품\s*4\D*등록 완료\s*4\D*끝나지 않음\s*0\D/);
    await control({ shop: { patchProduct: { slug: 'diary-000001', price_krw: 10000 } } });
    await control({ shop: { patchProduct: { slug: 'diary-000002', price_krw: 10000 } } });
    await tab.reload();
    // Publication has its own tab and its own selection (separate from series membership).
    await tab.getByRole('tab', { name: /^공개/ }).click();
    const list = tab.getByRole('list', { name: '공개할 상품 고르기' });
    await expect(list).toContainText('공개 전: 가격 없음');
    for (const slug of ['diary-000001', 'diary-000002', 'diary-000003']) await tab.getByLabel(`${slug} 공개 대상으로 선택`).check();
    const preview = tab.getByLabel('공개 미리보기');
    await expect(preview).toContainText('적용 범위: 선택 3개 가운데 2개를 공개합니다 · 공개할 수 없는 상품 1개는 그대로 둡니다.');
    await expect(preview).toContainText('diary-000003 TEST ONLY 묶음 3: 제외 (가격 없음)');
    // Between preview and confirmation, product 2 loses its price: the server refuses it, the other is published.
    await control({ shop: { patchProduct: { slug: 'diary-000002', price_krw: null } } });
    await tab.getByLabel('위 2개 상품을 공개합니다').check();
    await tab.getByRole('button', { name: '2개 공개' }).click();
    const outcome = tab.getByLabel('공개 결과');
    await expect(outcome).toContainText('공개 1개 · 이미 공개 0개 · 공개하지 못함 1개');
    await expect(outcome).toContainText('diary-000002:');
    shop = (await mockState()).shop;
    expect(shop.shopProducts.filter((p: { status: string }) => p.status === 'published').map((p: { slug: string }) => p.slug)).toEqual(['diary-000001']);
    await tab.screenshot({ path: info.outputPath('studio-batch-manage-1440.png'), fullPage: true });
    await tab.setViewportSize({ width: 360, height: 800 });
    await expect.poll(() => tab.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await tab.screenshot({ path: info.outputPath('studio-batch-manage-360.png') });
    await again.context.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

// Synthetic diary series (DEC-069): 55 editions shaped like the owner's; diary-000001 is the 1-year dated 2027 aqua_2027 edition.
const seriesColours = ['aqua_2027', 'sage', 'oatmeal', 'dusty_blue', 'rose_beige'];
type SeriesEdition = { slug: string; months: number; dated: boolean; from: number | null; to: number | null; colour: string };
function seriesEditions(): SeriesEdition[] {
  const out: SeriesEdition[] = [];
  const slug = () => `diary-${String(out.length + 1).padStart(6, '0')}`;
  for (let y = 1; y <= 5; y += 1) for (const colour of seriesColours) out.push({ slug: slug(), months: y * 12, dated: true, from: 2027, to: 2026 + y, colour });
  for (let y = 1; y <= 5; y += 1) for (const colour of seriesColours) out.push({ slug: slug(), months: y * 12, dated: false, from: null, to: null, colour });
  for (const colour of seriesColours) out.push({ slug: slug(), months: 6, dated: false, from: null, to: null, colour });
  return out;
}
// Each product's own cover (tests/support/diary-fixture.mjs): the exact real cover of its edition and colour where one
// exists in public/covers, otherwise its own TEST ONLY cover served by the mock. Never a cover of another edition.
const seriesId = (index: number) => `5e5e5e5e-0000-4000-8000-${String(index + 1).padStart(12, '0')}`;
/** The `src` a storefront card or page shows for the synthetic product at `index`. */
const seriesCoverSrc = (e: SeriesEdition, index: number) => {
  const path = diaryCoverPath(e, seriesId(index));
  return path.startsWith('/') ? path : `http://127.0.0.1:54329/storage/v1/object/public/product-covers/${path}`;
};
const seriesPrice: Record<number, number> = { 6: 5000, 12: 10000, 24: 15000, 36: 20000, 48: 25000, 60: 30000 };
const seriesProduct = (e: SeriesEdition, index: number, extra: Record<string, unknown> = {}) => ({
  id: seriesId(index), slug: e.slug,
  title: `TEST ONLY 다이어리 ${e.months}개월 ${e.dated ? `날짜 있음 ${e.from}-${e.to}` : '날짜 없음'} ${e.colour}`,
  description: 'TEST ONLY 합성 다이어리 소개', cover_path: diaryCoverPath(e, seriesId(index)), sort_order: 1000 + index,
  price_krw: null, status: 'draft', category: 'diary', duration_months: e.months, dated: e.dated, year_from: e.from, month_from: e.dated ? 1 : null,
  year_to: e.to, month_to: e.dated ? 12 : null, colour: e.colour, issue_year: null, issue_month: null, series: 'coconenne-diary', verified: true,
  asset: { id: `6f6f6f6f-0000-4000-8000-${String(index + 1).padStart(12, '0')}`, object_path: `test/${e.slug}.pdf`, byte_length: 1000, sha256: 'a'.repeat(64) },
  ...extra,
});

test('SERIES-00: transition — migration applied, nobody in the series yet: diary-000001 stays a standalone published product, orderable; drafts stay hidden; joining keeps it visible (local mock)', async ({ browser }) => {
  test.setTimeout(120_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  const editions = seriesEditions();
  // As in production right after migration 12: 55 drafts, diary-000001 published at 10,000, no product in any series.
  await control({ shop: { addProducts: editions.map((e, i) => seriesProduct(e, i, { series: null, ...(i === 0 ? { status: 'published', price_krw: 10000 } : {}) })) } });
  try {
    const { context, page } = await operatorPage(browser, app, '/diaries');
    await page.goto('/diaries');
    const standalone = page.getByRole('link', { name: /TEST ONLY 다이어리 12개월 날짜 있음 2027-2027 aqua_2027/ });
    await expect(standalone).toHaveAttribute('href', '/products/diary-000001');
    await expect(page.getByRole('link', { name: /^하루를 모으는 다이어리/ })).toHaveCount(0); // no edition card without members
    expect(await page.content()).not.toContain('diary-000002');
    await page.goto('/products/diary-000001');
    await expect(page.getByRole('heading', { name: '색상', exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('TEST ONLY 다이어리 12개월 날짜 있음 2027-2027 aqua_2027'); // standalone: its own title
    await expect(page.locator('[data-selected-colour]')).toHaveCount(0);
    // Diaries (DEC-075): price and 구매하기 on the product page; the order form is on the SKU's checkout page.
    const buy = page.locator('[data-diary-buy]');
    await expect(buy).toContainText('₩10,000');
    await expect(buy.getByRole('link', { name: '구매하기' })).toHaveAttribute('href', '/checkout/diary-000001');
    await expect(page.getByLabel('입금자명')).toHaveCount(0);
    expect((await page.request.get(`${app}/products/diary-000002`)).status()).toBe(404);
    // Drafts joining the series expose nothing; the published edition becomes the series' only option, still orderable.
    for (const e of editions) await control({ shop: { patchProduct: { slug: e.slug, series: 'coconenne-diary' } } });
    await page.goto('/diaries');
    await expect(page.getByRole('link', { name: '하루를 모으는 다이어리 1년 · 2027 날짜형: 아쿠아 2027 보기' })).toHaveAttribute('href', '/products/diary-000001');
    expect(await page.content()).not.toContain('diary-000002');
    await page.goto('/products/diary-000001');
    await expect(page.getByRole('heading', { name: '색상', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('하루를 모으는 다이어리 1년 · 2027 날짜형');
    await expect(page.locator('[data-selected-colour]')).toHaveText('선택한 색상 아쿠아 2027');
    await expect(buy.getByRole('link', { name: '구매하기' })).toHaveAttribute('href', '/checkout/diary-000001');
    await page.goto('/checkout/diary-000001');
    await expect(page.locator('form', { has: page.getByRole('heading', { name: '입금 정보' }) }).locator('input[name="expectedPrice"]')).toHaveValue('10000');
    expect((await page.request.get(`${app}/products/diary-000002`)).status()).toBe(404);
    expect((await page.request.get(`${app}/checkout/diary-000002`)).status()).toBe(404);
    await context.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('DIARY-04: diary editions — 11 products from 55 SKUs, colours only within an edition, related editions separate, checkout follows the SKU, nothing private leaks (local mock)', async ({ browser }, info) => {
  test.setTimeout(240_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  const editions = seriesEditions();
  const slugOf = (months: number, dated: boolean, colour: string) => editions.find((e) => e.months === months && e.dated === dated && e.colour === colour)!.slug;
  // As in production: all 55 registered as drafts; only diary-000001 published, at 10,000.
  await control({ shop: { addProducts: editions.map((e, i) => seriesProduct(e, i, i === 0 ? { status: 'published', price_krw: 10000 } : {})) } });
  try {
    const { context, page } = await operatorPage(browser, app, '/diaries');
    const group = page.locator('fieldset', { has: page.locator('legend', { hasText: '색상' }) });
    const checkout = page.locator('form', { has: page.getByRole('heading', { name: '입금 정보' }) });
    const buy = page.locator('[data-diary-buy]');
    const buyLink = buy.getByRole('link', { name: '구매하기' });
    const related = page.getByRole('region', { name: '같은 시리즈의 다른 다이어리' }).or(page.locator('section', { has: page.getByRole('heading', { name: '같은 시리즈의 다른 다이어리' }) }));
    const cardFor = (name: string) => page.getByRole('link', { name: new RegExp(`^하루를 모으는 다이어리 ${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}: `) });

    // Partial publication: one card for the one published edition (1년 · 2027 날짜형); no draft slug or title anywhere.
    await page.goto('/diaries');
    const card = cardFor('1년 · 2027 날짜형');
    await expect(card).toHaveAttribute('href', '/products/diary-000001');
    await expect(card).toContainText('날짜형 · 2027년 1월–12월 · 아쿠아 2027');
    await expect(card).toContainText('₩10,000');
    await expect(page.locator('a[href^="/products/"]')).toHaveCount(1);
    const listing = await page.content();
    expect(listing).not.toContain('diary-000002');
    expect(listing).not.toContain('날짜 있음 2027-2027 sage'); // no draft title
    expect(listing).not.toContain('날짜 없음 sage');
    await page.goto('/products/diary-000001');
    await expect(page.getByRole('heading', { name: '색상', exact: true })).toBeVisible();
    await expect(page.locator('legend')).toHaveText(['색상']); // no duration or date-format option
    await expect(group.locator('[aria-current="true"]')).toHaveText('아쿠아 2027 (선택됨)');
    await expect(page.locator('[data-colour-name]')).toHaveText('아쿠아 2027');
    // Only published colours of the edition are offered (DEC-076): the four drafts are not shown at all.
    await expect(group.locator('li')).toHaveCount(1);
    await expect(group.locator('[aria-disabled="true"]')).toHaveCount(0);
    await expect(page.locator('a[href^="/products/diary-"]')).toHaveCount(0); // no link to an unpublished edition
    await expect(related).toHaveCount(0);
    expect(await page.content()).not.toContain('diary-000002');
    await expect(buy).toContainText('₩10,000');
    await expect(buyLink).toHaveAttribute('href', '/checkout/diary-000001');
    expect((await page.request.get(`${app}/products/diary-000002`)).status()).toBe(404);

    // All 55 published at the approved prices: 11 products; 1년 shows two; a colour filter opens that colour.
    for (const [i, e] of editions.entries()) await control({ shop: { patchProduct: { slug: e.slug, status: 'published', price_krw: seriesPrice[e.months], id: seriesProduct(e, i).id } } });
    await page.goto('/diaries');
    await expect(page.locator('a[href^="/products/"]')).toHaveCount(11);
    await expect(cardFor('1년 · 2027 날짜형')).toContainText('₩10,000');
    await expect(cardFor('5년 · 2027–2031 날짜형')).toContainText('₩30,000');
    await expect(cardFor('6개월 · 만년형')).toContainText('만년형 · 날짜를 직접 적어 씁니다 · 색상 5가지');
    await expect(page.getByText('날짜 있음 · 없음')).toHaveCount(0);
    await page.goto('/diaries?duration=12');
    await expect(page.locator('a[href^="/products/"]')).toHaveCount(2);
    await expect(page.locator('summary')).toContainText('결과 2개'); // the phone filter bar counts products, not SKUs
    await expect(cardFor('1년 · 2027 날짜형')).toBeVisible();
    await expect(cardFor('1년 · 만년형')).toBeVisible();
    await page.goto('/diaries?duration=6');
    await expect(cardFor('6개월 · 만년형')).toHaveAttribute('href', `/products/${slugOf(6, false, 'sage')}`); // its fixed default colour (DEC-074)
    await page.goto('/diaries?duration=24&format=dated&colour=sage');
    await expect(cardFor('2년 · 2027–2028 날짜형')).toHaveAttribute('href', `/products/${slugOf(24, true, 'sage')}`);
    await page.goto('/diaries?colour=sage');
    const sageLinks = await page.locator('a[href^="/products/"]').evaluateAll((list) => list.map((a) => a.getAttribute('href')));
    expect(sageLinks).toHaveLength(11);
    expect(sageLinks.every((href) => editions.some((e) => `/products/${e.slug}` === href && e.colour === 'sage'))).toBe(true);

    // Card covers (DEC-074): fixed, varied defaults; aqua_2027 previewed on desktop hover or keyboard focus only, as a picture.
    await page.goto('/diaries');
    const shownColour = async (href: string | null) => editions.find((e) => `/products/${e.slug}` === href)!.colour;
    const defaults = await page.locator('a[href^="/products/"]').evaluateAll((list) => list.map((a) => a.getAttribute('href')));
    const defaultColours = await Promise.all(defaults.map(shownColour));
    expect(new Set(defaultColours)).toEqual(new Set(['sage', 'oatmeal', 'dusty_blue', 'rose_beige']));
    await page.reload();
    expect(await page.locator('a[href^="/products/"]').evaluateAll((list) => list.map((a) => a.getAttribute('href')))).toEqual(defaults); // stable on refresh
    const oneYear = cardFor('1년 · 2027 날짜형');
    await expect(oneYear).toHaveAttribute('href', `/products/${slugOf(12, true, 'oatmeal')}`);
    await expect(oneYear).toHaveAccessibleName('하루를 모으는 다이어리 1년 · 2027 날짜형: 색상 5가지 중 고르기');
    await expect(oneYear.locator('img')).toHaveCount(1); // the preview is not requested before it is wanted
    const coverOf = (months: number, dated: boolean, colour: string) => {
      const index = editions.findIndex((e) => e.months === months && e.dated === dated && e.colour === colour);
      return seriesCoverSrc(editions[index], index);
    };
    await expect(oneYear.locator('img')).toHaveAttribute('src', coverOf(12, true, 'oatmeal'));
    // Hover and focus work only once the card's listeners are attached (hydration); wait for that, not for a delay.
    const previewReady = (card: ReturnType<typeof cardFor>) => expect(card.locator('[data-preview]')).toHaveAttribute('data-preview-ready', 'true');
    await previewReady(oneYear);
    const box = await oneYear.boundingBox();
    await oneYear.hover();
    await expect(oneYear.locator('img')).toHaveCount(2);
    await expect(oneYear.locator('img').nth(1)).toHaveAttribute('src', coverOf(12, true, 'aqua_2027'));
    await expect(oneYear.locator('[data-preview]')).toHaveAttribute('data-preview', 'on');
    expect(await oneYear.locator('img').nth(1).evaluate((img) => getComputedStyle(img).transitionDuration)).toBe('0.24s');
    await expect(oneYear).toHaveAttribute('href', `/products/${slugOf(12, true, 'oatmeal')}`); // the link never changes
    const after = await oneYear.boundingBox();
    expect([after!.width, after!.height]).toEqual([box!.width, box!.height]); // no layout shift (hover may scroll the page)
    await page.screenshot({ path: info.outputPath('diaries-hover-1440.png') });
    await page.mouse.move(5, 5);
    await expect(oneYear.locator('[data-preview]')).toHaveAttribute('data-preview', 'off');
    // Keyboard focus previews too; Enter opens the default SKU (the checkout follows it, not the preview).
    const sixMonths = cardFor('6개월 · 만년형');
    await previewReady(sixMonths);
    await page.locator('body').click({ position: { x: 1, y: 1 } });
    for (let i = 0; i < 80 && !(await sixMonths.evaluate((a) => a === document.activeElement)); i += 1) await pressTab(page);
    await expect(sixMonths).toBeFocused();
    await expect(sixMonths.locator('[data-preview]')).toHaveAttribute('data-preview', 'on');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(`${app}/products/${slugOf(6, false, 'sage')}`);
    await expect(page.locator('[data-selected-colour]')).toHaveText('선택한 색상 세이지');
    await expect(buy).toContainText('₩5,000');
    await expect(buyLink).toHaveAttribute('href', `/checkout/${slugOf(6, false, 'sage')}`);
    // A hovered card still opens its default SKU.
    await page.goto('/diaries');
    await cardFor('2년 · 만년형').hover();
    await cardFor('2년 · 만년형').click();
    await expect(page).toHaveURL(`${app}/products/${slugOf(24, false, 'sage')}`);
    // An active colour filter shows and links to exactly that colour, with no preview.
    await page.goto('/diaries?colour=rose_beige');
    const roseCard = cardFor('1년 · 2027 날짜형');
    await expect(roseCard).toHaveAccessibleName('하루를 모으는 다이어리 1년 · 2027 날짜형: 로즈 베이지 보기');
    await expect(roseCard).toHaveAttribute('href', `/products/${slugOf(12, true, 'rose_beige')}`);
    await roseCard.hover();
    await expect(roseCard.locator('img')).toHaveCount(1);
    await expect(roseCard.locator('img')).toHaveAttribute('src', coverOf(12, true, 'rose_beige'));
    await expect(roseCard.locator('[data-preview]')).toHaveCount(0);
    // Reduced motion: the preview swaps without a transition.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/diaries');
    await previewReady(oneYear);
    await oneYear.hover();
    await expect(oneYear.locator('[data-preview]')).toHaveAttribute('data-preview', 'on');
    expect(await oneYear.locator('img').nth(1).evaluate((img) => getComputedStyle(img).transitionDuration)).toBe('0s');
    await page.emulateMedia({ reducedMotion: null });
    // Touch at 360 px: no preview, and the first tap follows the link.
    const touch = await browser.newContext({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true });
    const phone = await touch.newPage();
    await phone.goto(`${app}/diaries`);
    const phoneCard = phone.getByRole('link', { name: /^하루를 모으는 다이어리 1년 · 2027 날짜형: / });
    await phoneCard.scrollIntoViewIfNeeded();
    expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await phoneCard.tap();
    await expect(phone).toHaveURL(`${app}/products/${slugOf(12, true, 'oatmeal')}`);
    await phone.goBack();
    await expect(phone.getByRole('link', { name: /^하루를 모으는 다이어리 1년 · 2027 날짜형: / }).locator('img')).toHaveCount(1); // never previewed
    await touch.close();
    // The catalog cards keep the same defaults and hover preview.
    await page.goto('/diaries');
    await expect(page.locator('main').getByRole('link', { name: '하루를 모으는 다이어리 1년 · 2027 날짜형: 색상 5가지 중 고르기' })).toHaveAttribute('href', `/products/${slugOf(12, true, 'oatmeal')}`);
    const defaultCard = page.locator('main').getByRole('link', { name: '하루를 모으는 다이어리 1년 · 2027 날짜형: 색상 5가지 중 고르기' });
    // The cover stays inside its frame (the preview wrapper must not let it grow to its natural size).
    const frame = await defaultCard.locator('div').first().boundingBox();
    const cover = await defaultCard.locator('img').first().boundingBox();
    expect(cover!.height).toBeLessThanOrEqual(frame!.height);
    expect(cover!.width).toBeLessThanOrEqual(frame!.width);
    await expect(defaultCard.locator('[data-preview]')).toHaveAttribute('data-preview-ready', 'true');
    await defaultCard.hover();
    await expect(defaultCard.locator('[data-preview]')).toHaveAttribute('data-preview', 'on');
    await expect(defaultCard).toHaveAttribute('href', `/products/${slugOf(12, true, 'oatmeal')}`);

    // Exact SKU URL selects that exact edition and colour (shareable); colours stay inside it; other editions are related products.
    await page.goto(`/products/${slugOf(36, false, 'oatmeal')}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('하루를 모으는 다이어리 3년 · 만년형'); // shared name, not the SKU title
    await expect(page.locator('[data-selected-colour]')).toHaveText('선택한 색상 오트밀');
    await expect(page).toHaveTitle(/날짜 없는 3년 디지털 다이어리 PDF, 만년형 속지 · 오트밀/);
    await expect(group.locator('[aria-current="true"]')).toHaveText('오트밀 (선택됨)');
    await expect(page.locator('[data-colour-name]')).toHaveText('오트밀');
    await expect(page.getByText('의 색상입니다')).toHaveCount(0); // no explanation of how colour navigation works
    const colourHrefs = await group.locator('a').evaluateAll((list) => list.map((a) => a.getAttribute('href')));
    expect(colourHrefs.sort()).toEqual(seriesColours.filter((c) => c !== 'oatmeal').map((c) => `/products/${slugOf(36, false, c)}`).sort());
    await expect(related.getByRole('link', { name: '하루를 모으는 다이어리 3년 · 2027–2029 날짜형' })).toHaveAttribute('href', `/products/${slugOf(36, true, 'oatmeal')}`);
    await expect(related.getByRole('link')).toHaveCount(10);

    // Changing colour: title, cover, price and checkout target follow; the URL is the chosen SKU.
    await page.goto('/products/diary-000001');
    await group.getByRole('link', { name: '색상 세이지' }).click();
    await expect(page).toHaveURL(`${app}/products/${slugOf(12, true, 'sage')}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('하루를 모으는 다이어리 1년 · 2027 날짜형'); // the heading stays the group's
    await expect(page.locator('[data-selected-colour]')).toHaveText('선택한 색상 세이지');
    await expect(buy).toContainText('₩10,000');
    await expect(buyLink).toHaveAttribute('href', `/checkout/${slugOf(12, true, 'sage')}`);
    // 구매하기 is disabled while the next SKU loads; a slow answer is shown only when it is the latest choice.
    const slow = slugOf(12, true, 'rose_beige');
    const fast = slugOf(12, true, 'oatmeal');
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route(`**/products/${slow}**`, async (route) => { await held; await route.continue(); });
    await group.getByRole('link', { name: '색상 로즈 베이지' }).click();
    await expect(page.getByRole('status').filter({ hasText: '고른 색상을 불러오는 중입니다' })).toBeVisible();
    await expect(buy.getByRole('button', { name: '구매하기' })).toBeDisabled();
    await expect(buyLink).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('diary-options-loading-1440.png') });
    await group.getByRole('link', { name: '색상 오트밀' }).click(); // a newer choice while the older one is still loading
    await expect(page).toHaveURL(`${app}/products/${fast}`);
    release();
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(`${app}/products/${fast}`); // the older answer never replaces the newer choice
    await expect(buyLink).toHaveAttribute('href', `/checkout/${fast}`);
    await page.unroute(`**/products/${slow}**`);
    // Keyboard: colours are links in order; Enter opens the chosen SKU.
    await group.getByRole('link', { name: '색상 더스티 블루' }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(`${app}/products/${slugOf(12, true, 'dusty_blue')}`);
    await expect(page.locator('[data-selected-colour]')).toHaveText('선택한 색상 더스티 블루');
    await expect(buyLink).toHaveAttribute('href', `/checkout/${slugOf(12, true, 'dusty_blue')}`);
    // Another duration is a separate product, opened from the related list (same colour), never an option here.
    await related.getByRole('link', { name: '하루를 모으는 다이어리 2년 · 2027–2028 날짜형' }).click();
    await expect(page).toHaveURL(`${app}/products/${slugOf(24, true, 'dusty_blue')}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('하루를 모으는 다이어리 2년 · 2027–2028 날짜형');
    await expect(page.locator('[data-selected-colour]')).toHaveText('선택한 색상 더스티 블루');
    await expect(buy).toContainText('₩15,000');
    // Ordering binds the chosen SKU and its price, through that SKU's checkout page (DEC-075).
    await buyLink.click();
    await expect(page).toHaveURL(`${app}/checkout/${slugOf(24, true, 'dusty_blue')}`);
    await expect(checkout.getByRole('button', { name: '₩15,000 주문하기' })).toBeEnabled();
    await checkout.getByRole('radio', { name: '테스트은행' }).check();
    await checkout.getByLabel('입금자명').fill('합성 입금자');
    await checkout.getByRole('checkbox').check();
    await checkout.getByRole('button', { name: '₩15,000 주문하기' }).click();
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
    const orders = (await mockState()).shop.shopOrders;
    const ordered = orders[orders.length - 1];
    expect([ordered.title_snapshot, ordered.price_krw]).toEqual(['TEST ONLY 다이어리 24개월 날짜 있음 2027-2028 dusty_blue', 15000]);

    for (const width of [1440, 360]) {
      await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
      await page.goto(`/products/${slugOf(12, true, 'aqua_2027')}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: info.outputPath(`diary-options-${width}.png`), fullPage: true });
      await page.goto('/diaries');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: info.outputPath(`diaries-series-${width}.png`), fullPage: true });
    }
    await context.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

// Diary interior previews (DEC-075): edition → page numbers and the colour the shared pages come from. Written out here
// independently of lib/diary-previews.ts so a change there must be matched deliberately.
const previewPlan: Record<string, { pages: number[]; sample: string; total: number }> = {
  '6month-undated': { pages: [2, 3, 4, 5, 196], sample: 'sage', total: 197 },
  '1year-dated-2027': { pages: [2, 3, 4, 5, 381], sample: 'oatmeal', total: 382 },
  '1year-undated': { pages: [2, 3, 4, 5, 388], sample: 'dusty_blue', total: 389 },
  ...Object.fromEntries([2, 3, 4, 5].flatMap((y) => [
    [`${y}year-dated-2027-${2026 + y}`, { pages: [2, 3, 4, 5, 65, 382], sample: ['rose_beige', 'oatmeal', 'rose_beige', 'oatmeal'][y - 2], total: 383 }],
    [`${y}year-undated`, { pages: [2, 3, 4, 5, 388], sample: ['sage', 'dusty_blue', 'sage', 'dusty_blue'][y - 2], total: 389 }],
  ])),
};
const previewKey = (e: SeriesEdition) => (e.months === 6 ? '6month-undated' : e.dated ? (e.months === 12 ? '1year-dated-2027' : `${e.months / 12}year-dated-2027-${e.to}`) : `${e.months / 12}year-undated`);
const expectedPreviews = (e: SeriesEdition) => {
  const plan = previewPlan[previewKey(e)];
  return plan.pages.map((n) => `/previews/diary/diary-${previewKey(e)}-${(n === 5 ? e.colour : plan.sample).replace('_', '-')}-p${String(n).padStart(3, '0')}.jpg`);
};

test('DIARY-06: diary previews and separate checkout — matching pages for all 55 SKUs, viewer, login return, exact SKU and price, no order before the final submission, notice and price changes, duplicates and a lost answer (local mock)', async ({ browser, request }, info) => {
  test.setTimeout(300_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const orders = async () => (await (await fetch(`${mock}/__state`)).json()).shop.shopOrders as { id: string; title_snapshot: string; price_krw: number; payment: { depositor_name: string } }[];
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  const editions = seriesEditions();
  await control({ shop: { addProducts: editions.map((e, i) => seriesProduct(e, i, { status: 'published', price_krw: seriesPrice[e.months] })) } });
  const slugOf = (months: number, dated: boolean, colour: string) => editions.find((e) => e.months === months && e.dated === dated && e.colour === colour)!.slug;
  const errors: string[] = [];
  try {
    // Signed out, every SKU: exactly its edition's pages, the shared ones from the sample colour and the daily page
    // from its own colour; 구매하기 leads to its own checkout; no order form, bank choice or depositor field.
    for (const e of editions) {
      const html = await (await request.get(`${app}/products/${e.slug}`)).text();
      const hrefs = [...new Set([...html.matchAll(/href="(\/previews\/diary\/[^"]+)"/g)].map((m) => m[1]))];
      expect(hrefs, e.slug).toEqual(expectedPreviews(e));
      expect(html).toContain(`href="/checkout/${e.slug}"`);
      expect(html).not.toContain('name="depositor"');
      expect(html).not.toContain('name="agree"');
    }
    // Every preview file is served as an image.
    const files = [...new Set(editions.flatMap(expectedPreviews))];
    expect(files).toHaveLength(103);
    for (const file of files) {
      const response = await request.get(`${app}${file}`);
      expect([response.status(), response.headers()['content-type']], file).toEqual([200, 'image/jpeg']);
    }
    // Signed-out checkout: login first, returning to the exact SKU's checkout. Missing → 404; workbooks keep their page.
    const rose5 = slugOf(60, true, 'rose_beige');
    const out = await request.get(`${app}/checkout/${rose5}`, { maxRedirects: 0 });
    expect([out.status(), out.headers().location]).toEqual([307, `/login?next=${encodeURIComponent(`/checkout/${rose5}`)}`]);
    expect((await request.get(`${app}/checkout/diary-999999`)).status()).toBe(404);
    const workbook = await request.get(`${app}/checkout/bimoji-monthly-01`, { maxRedirects: 0 });
    expect([workbook.status(), workbook.headers().location]).toEqual([307, '/books/bimoji-monthly-01']);

    const context = await browser.newContext({ baseURL: app, viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const stopWatching = await watchPageErrors(page, errors);
    const gallery = page.getByRole('list', { name: /내지 미리보기$/ });
    const figures = gallery.locator('figure');
    const dialog = page.getByRole('dialog');
    const indicator = dialog.locator('p[aria-live]');

    // A non-default colour: one page in the selected colour, the rest labelled as the sample colour.
    await page.goto(`/products/${rose5}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('하루를 모으는 다이어리 5년 · 2027–2031 날짜형');
    await expect(page.getByRole('heading', { name: '안에 담긴 구성' })).toBeVisible();
    await expect(page.locator('[data-diary-contents]')).toContainText('기록 페이지 366장');
    await expect(page.locator('[data-diary-contents]')).toContainText('2027·2029·2030·2031년 칸에는');
    await expect(figures).toHaveCount(6);
    await expect(figures.locator('[data-exact-colour="true"]')).toHaveText(['고른 색상 · 로즈 베이지']);
    await expect(figures.locator('[data-exact-colour="false"]')).toHaveText(Array(5).fill('오트밀 색상 견본'));
    await expect(figures.locator('p').filter({ hasText: /쪽 중/ })).toContainText(['383쪽 중 2쪽', '383쪽 중 3쪽', '383쪽 중 4쪽', '383쪽 중 5쪽', '383쪽 중 65쪽', '383쪽 중 382쪽']);
    await expect(figures.locator('h3')).toHaveText(['사용 안내', '2027~2031년의 기록 · 목차', '1월 · 날짜 목차', '1월 1일 · 같은 날의 기록', '2월 29일 · 윤년', '다섯 해를 지나온 나에게']);
    await expect(page.locator('[data-preview-colours]')).toContainText('‘1월 1일 · 같은 날의 기록’ 쪽은 고른 색상(로즈 베이지)의 내지이고, 나머지 쪽은 오트밀 색상 견본입니다.');
    await expect(page.locator('main')).not.toContainText('2032');
    // Viewer: page labels, colour note, keyboard paging that stops at the ends; the whole 3:4 page fits.
    await figures.first().getByRole('link').click();
    await expect(indicator).toHaveText('383쪽 중 2쪽 · 미리 보기 1/6 · 오트밀 색상 견본');
    await expectWholePage(page, 1600 / 1200);
    await page.keyboard.press('ArrowLeft');
    await expect(indicator).toContainText('미리 보기 1/6');
    for (let i = 0; i < 3; i += 1) await page.keyboard.press('ArrowRight');
    await expect(indicator).toHaveText('383쪽 중 5쪽 · 미리 보기 4/6 · 고른 색상 · 로즈 베이지');
    await expect(dialog.locator('[data-viewer-stage] img')).toHaveAttribute('alt', /로즈 베이지 색상/);
    await page.screenshot({ path: info.outputPath('diary-viewer-1440.png') });
    for (let i = 0; i < 4; i += 1) await page.keyboard.press('ArrowRight');
    await expect(indicator).toContainText('미리 보기 6/6');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    // The edition's default colour: every page is that colour.
    await page.goto(`/products/${slugOf(60, true, 'oatmeal')}`);
    await expect(figures.locator('[data-exact-colour="true"]')).toHaveCount(6);
    await expect(page.locator('[data-preview-colours]')).toContainText('모든 쪽이 고른 색상(오트밀)의 내지입니다.');
    // Undated editions name no year anywhere in the previews or contents.
    await page.goto(`/products/${slugOf(24, false, 'aqua_2027')}`);
    await expect(figures).toHaveCount(5);
    await expect(page.locator('[data-diary-contents]')).not.toContainText(/20\d\d/);
    await expect(gallery).not.toContainText(/(?<!아쿠아 )20\d\d/); // “아쿠아 2027” is a colour name, not a year
    await expect(figures.locator('[data-exact-colour="true"]')).toHaveText(['고른 색상 · 아쿠아 2027']);
    for (const width of [1440, 360]) {
      await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
      await page.goto(`/products/${rose5}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: info.outputPath(`diary-product-${width}.png`), fullPage: true });
    }
    await page.setViewportSize({ width: 1440, height: 900 });

    // 구매하기 while signed out → Google login → back on exactly this SKU's checkout. Nothing is ordered on the way.
    await page.goto(`/products/${rose5}`);
    await page.locator('[data-diary-buy]').getByRole('link', { name: '구매하기' }).click();
    await expect(page).toHaveURL(`${app}/login?next=${encodeURIComponent(`/checkout/${rose5}`)}`);
    await page.getByRole('button', { name: 'Google로 계속하기' }).click();
    await expect(page).toHaveURL(`${app}/checkout/${rose5}`);
    expect(await orders()).toHaveLength(0);
    const product = page.locator('[data-checkout-product]');
    const form = page.locator('form', { has: page.getByRole('heading', { name: '입금 정보' }) });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('하루를 모으는 다이어리 5년 · 2027–2031 날짜형');
    await expect(page.locator('[data-checkout-colour]')).toHaveText('선택한 색상 로즈 베이지');
    for (const text of ['TEST ONLY 다이어리 60개월 날짜 있음 2027-2031 rose_beige', '5년', '날짜형 · 2027년 1월 – 2031년 12월', '로즈 베이지', '₩30,000', '배송 없음']) await expect(product).toContainText(text);
    await expect(product.getByRole('img', { name: /로즈 베이지 표지/ })).toBeVisible();
    await expect(page.locator('[data-transfer-flow]')).toContainText('아직 결제가 끝난 것이 아닙니다');
    await expect(page.getByRole('link', { name: '← 상품으로 돌아가기' })).toHaveAttribute('href', `/products/${rose5}`);
    await expect(form.locator('input[name="expectedPrice"]')).toHaveValue('30000');
    await expect(form.getByRole('radio')).toHaveCount(2);
    // One authoritative summary above the form (DEC-075 refinement): the form starts with the bank and depositor,
    // repeats no product, amount or payment rows, and the 24-hour rule appears exactly once, in the transfer note.
    await expect(form.locator('dl, [data-checkout-price]')).toHaveCount(0);
    await expect(page.locator('[data-checkout-price]')).toHaveCount(1);
    expect(await form.evaluate((f) => [...f.querySelectorAll('input:not([type=hidden]), textarea, select')].map((el) => (el as HTMLInputElement).name).slice(0, 3))).toEqual(['account', 'account', 'depositor']);
    await expect(page.locator('[data-deadline-rule]')).toHaveCount(1);
    await expect(page.locator('[data-transfer-flow] [data-deadline-rule]')).toContainText('주문 후 24시간 안에 입금해 주세요');
    expect(await page.locator('main').evaluate((m) => (m as HTMLElement).innerText.split('결제 금액').length - 1)).toBe(1);
    await expect(form).not.toContainText('000-0000-0001'); // account number only on the created order
    await expect(form.getByRole('region', { name: 'TEST ONLY purchase notice 전문' })).toContainText('Synthetic purchase notice');
    await expect(form.getByRole('checkbox')).not.toBeChecked();
    await expect(page.getByText(/우편번호|배송지|주소를 입력/)).toHaveCount(0);
    for (const width of [1440, 360]) {
      await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: info.outputPath(`diary-checkout-${width}.png`), fullPage: true });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    // Signed in, 구매하기 opens the checkout directly; a direct URL opens exactly that SKU and price.
    await page.goto(`/products/${slugOf(12, false, 'sage')}`);
    await page.locator('[data-diary-buy]').getByRole('link', { name: '구매하기' }).click();
    await expect(page).toHaveURL(`${app}/checkout/${slugOf(12, false, 'sage')}`);
    await expect(form.locator('input[name="expectedPrice"]')).toHaveValue('10000');
    await expect(product).toContainText('만년형 · 날짜를 직접 적어 원하는 때에 시작');
    expect(await orders()).toHaveLength(0);

    // The agreement never carries over to another SKU.
    await page.goto(`/checkout/${rose5}`);
    await form.getByRole('checkbox').check();
    await page.goto(`/checkout/${slugOf(36, true, 'sage')}`);
    await expect(form.locator('input[name="expectedPrice"]')).toHaveValue('20000');
    await expect(form.getByRole('checkbox')).not.toBeChecked();

    // A notice activated while the customer reads: the database refuses the old version; the page shows the new one, unaccepted.
    await page.goto(`/checkout/${rose5}`);
    await form.getByRole('radio', { name: '테스트은행' }).check();
    await form.getByLabel('입금자명').fill('합성 입금자');
    await form.getByRole('checkbox').check();
    await control({ shop: { activatePurchaseNotice: { id: 'test-purchase-v2', title: 'TEST ONLY 구매 안내 v2', body: '[상품]\n- TEST ONLY 합성 안내 문장입니다.\n\n[취소와 환불]\nTEST ONLY 합성 문단입니다.' } } });
    await form.getByRole('button', { name: '₩30,000 주문하기' }).click();
    await expect(page).toHaveURL(`${app}/checkout/${rose5}?error=CN_CONSENT_INVALID`);
    await expect(page.locator('main').getByRole('alert')).toContainText('현재 적용 중인 안내 버전이 아닙니다');
    await expect(form).toHaveAttribute('data-consent-version', 'test-purchase-v2');
    await expect(form.locator('[data-notice-layout="outline"] ol li')).toHaveText(['상품', '취소와 환불']);
    await expect(form.getByRole('checkbox')).not.toBeChecked();
    await expect(form.getByRole('checkbox')).toHaveAccessibleName('위 구매 안내를 확인하고 주문합니다.');
    await expect(form.locator('input[name="consentDocument"]')).toHaveValue('test-purchase-v2');
    await form.getByRole('button', { name: '전문 모두 펼치기' }).click();
    await expect(form.getByRole('button', { name: '전문 줄여 보기' })).toHaveAttribute('aria-expanded', 'true');
    expect(await orders()).toHaveLength(0);

    // A price changed after the page loaded: refused, nothing ordered; the page then shows the new price.
    await form.getByRole('radio', { name: '테스트은행' }).check();
    await form.getByLabel('입금자명').fill('합성 입금자');
    await form.getByRole('checkbox').check();
    await control({ shop: { patchProduct: { slug: rose5, price_krw: 31000 } } });
    await form.getByRole('button', { name: '₩30,000 주문하기' }).click();
    await expect(page).toHaveURL(`${app}/checkout/${rose5}?error=CN_PRICE_CHANGED`);
    await expect(form.locator('input[name="expectedPrice"]')).toHaveValue('31000');
    expect(await orders()).toHaveLength(0);
    await control({ shop: { patchProduct: { slug: rose5, price_krw: 30000 } } });

    // A lost answer: the order is created but the browser never hears back. Submitting again opens the same order.
    await page.goto(`/checkout/${rose5}`);
    await form.getByRole('radio', { name: '테스트은행' }).check();
    await form.getByLabel('입금자명').fill('합성 입금자');
    await form.getByRole('checkbox').check();
    let lost = false;
    let dropped!: () => void;
    const answerDropped = new Promise<void>((resolve) => { dropped = resolve; });
    await page.route(`**/checkout/${rose5}`, async (route) => {
      if (route.request().method() !== 'POST' || lost) return route.continue();
      lost = true;
      await route.fetch(); // reaches the server
      await route.abort('connectionreset');
      dropped();
    });
    stopWatching(); // the aborted request may surface as a client error; that is the point here
    await form.getByRole('button', { name: '₩30,000 주문하기' }).click();
    await expect.poll(async () => (await orders()).length).toBe(1);
    // The order exists before the handler has dropped the answer: removing the route earlier would let the answer through.
    await answerDropped;
    await page.unroute(`**/checkout/${rose5}`);
    await page.goto(`/checkout/${rose5}`);
    await watchPageErrors(page, errors);
    await form.getByRole('radio', { name: '예시뱅크' }).check();
    await form.getByLabel('입금자명').fill('다른 이름');
    await form.getByRole('checkbox').check();
    await form.getByRole('button', { name: '₩30,000 주문하기' }).dblclick(); // a double submission too
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
    const list = await orders();
    expect(list).toHaveLength(1);
    expect(page.url()).toBe(`${app}/orders/${list[0].id}`);
    expect([list[0].title_snapshot, list[0].price_krw, list[0].payment.depositor_name]).toEqual(['TEST ONLY 다이어리 60개월 날짜 있음 2027-2031 rose_beige', 30000, '합성 입금자']);
    const instructions = page.locator('section', { has: page.getByRole('heading', { name: '입금 안내' }) });
    for (const text of ['₩30,000', '테스트은행', '000-0000-0001', '합성 예금주', '합성 입금자']) await expect(instructions).toContainText(text);
    await expect(page.locator('main')).toContainText('입금 기한');

    // Published but not orderable (no price): no 구매하기 and no form, on the product page and its checkout. Unpublished: 404.
    const unpriced = slugOf(48, false, 'oatmeal');
    await control({ shop: { patchProduct: { slug: unpriced, price_krw: null } } });
    await page.goto(`/products/${unpriced}`);
    await expect(page.getByRole('heading', { name: '판매 준비 중' })).toBeVisible();
    await expect(page.getByRole('link', { name: '구매하기' })).toHaveCount(0);
    await page.goto(`/checkout/${unpriced}`);
    await expect(page.getByRole('heading', { name: '판매 준비 중' })).toBeVisible();
    await expect(form).toHaveCount(0);
    await control({ shop: { patchProduct: { slug: unpriced, status: 'draft' } } });
    expect((await page.goto(`/checkout/${unpriced}`))?.status()).toBe(404);
    expect(await orders()).toHaveLength(1);
    await context.close();

    // Touch at 360 px: thumbnails select pages by tap; the viewer fits the page; no horizontal overflow.
    const touch = await browser.newContext({ baseURL: app, viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true });
    const phone = await touch.newPage();
    await watchPageErrors(phone, errors);
    await phone.goto(`/products/${slugOf(6, false, 'rose_beige')}`);
    expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    const phoneFigures = phone.getByRole('list', { name: /내지 미리보기$/ }).locator('figure');
    await expect(phoneFigures).toHaveCount(5);
    await phoneFigures.first().getByRole('link').tap();
    const phoneDialog = phone.getByRole('dialog');
    await expect(phoneDialog.locator('p[aria-live]')).toHaveText('197쪽 중 2쪽 · 미리 보기 1/5 · 세이지 색상 견본');
    await expectWholePage(phone, 1600 / 1200);
    await phoneDialog.getByRole('button', { name: /^5쪽 · / }).tap();
    await expect(phoneDialog.locator('p[aria-live]')).toHaveText('197쪽 중 5쪽 · 미리 보기 4/5 · 고른 색상 · 로즈 베이지');
    await phone.screenshot({ path: info.outputPath('diary-viewer-360.png') });
    await phoneDialog.getByRole('button', { name: '닫기' }).tap();
    await expect(phoneDialog).toHaveCount(0);
    await touch.close();
    expect(errors).toEqual([]);
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('DIARY-07: diary hero — two aligned rows in the usual column widths, compact swatches (published colours only, keyboard and touch), compact purchase, no seller card, phone order (local mock)', async ({ browser }, info) => {
  test.setTimeout(180_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two', seller: { business_name: 'TEST ONLY 합성상점', business_number: '000-00-00001', support_email: 'help@example.test' } } });
  const editions = seriesEditions();
  const slugOf = (months: number, dated: boolean, colour: string) => editions.find((e) => e.months === months && e.dated === dated && e.colour === colour)!.slug;
  const longIntro = Array.from({ length: 9 }, (_, n) => `TEST ONLY 긴 소개 문단 ${n + 1}: 하루에 한 장씩 쓰는 기록을 오래 이어 가도록 만든 디지털 다이어리입니다. 글과 사진을 함께 남길 수 있습니다.`).join('\n');
  // A 56th SKU whose record period (2028–2032) matches no inspected edition: it keeps its database description.
  const odd: SeriesEdition = { slug: 'diary-000056', months: 60, dated: true, from: 2028, to: 2032, colour: 'sage' };
  await control({ shop: { addProducts: [seriesProduct(odd, 55, { status: 'published', price_krw: 30000, description: longIntro })] } });
  await control({ shop: { addProducts: editions.map((e, i) => seriesProduct(e, i, {
    status: 'published', price_krw: e.months === 48 && e.dated && e.colour === 'sage' ? null : seriesPrice[e.months],
    ...(e.months === 60 && e.dated ? { description: longIntro } : e.months === 6 ? { description: 'TEST ONLY 짧은 소개' } : {}),
    // Only four colours of the 3년 만년형 are published: the fifth is not offered at all.
    ...(e.months === 36 && !e.dated && e.colour === 'aqua_2027' ? { status: 'draft' } : {}),
  })) } });
  const errors: string[] = [];
  const context = await browser.newContext({ baseURL: app, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await watchPageErrors(page, errors);
  const hero = page.locator('[data-diary-hero]');
  const cells = hero.locator(':scope > div');
  const box = async (n: number) => (await cells.nth(n).boundingBox())!;
  const swatches = page.locator('[data-diary-colours] fieldset');
  const buy = page.locator('[data-diary-buy]');
  // Two aligned rows: the intro starts with the cover; the colour and purchase cells start on one line and end on one line.
  const expectRows = async (label: string) => {
    const [cover, intro, colour, purchase] = [await box(0), await box(1), await box(2), await box(3)];
    expect(Math.abs(cover.y - intro.y), `${label} row 1 top`).toBeLessThanOrEqual(1);
    expect(Math.abs(colour.y - purchase.y), `${label} row 2 top`).toBeLessThanOrEqual(1);
    expect(Math.abs(colour.height - purchase.height), `${label} row 2 height`).toBeLessThanOrEqual(1);
    expect(colour.y, `${label} row 2 below the cover`).toBeGreaterThanOrEqual(cover.y + cover.height);
    expect(Math.abs(intro.y + intro.height + 16 - colour.y), `${label} intro fills row 1`).toBeLessThanOrEqual(1);
    expect(Math.abs(colour.x - cover.x), `${label} colour under cover`).toBeLessThanOrEqual(1);
    expect(Math.abs(purchase.x - intro.x), `${label} purchase under intro`).toBeLessThanOrEqual(1);
    // Nothing inside is clipped or squashed.
    for (const n of [1, 2, 3]) expect(await cells.nth(n).evaluate((el) => el.scrollHeight - el.clientHeight), `${label} cell ${n} not clipped`).toBeLessThanOrEqual(0);
    // The cover keeps its 3:4 ratio.
    const img = (await cells.nth(0).locator('img').boundingBox())!;
    expect(Math.abs(img.width / img.height - 0.75), `${label} cover ratio`).toBeLessThan(0.01);
    return { cover, intro, colour, purchase };
  };
  try {
    // Column widths are those of every other product page (.split: 0.8fr | 1.2fr with the clamp gap).
    const rose5 = slugOf(60, true, 'rose_beige');
    await page.goto(`/products/${rose5}`);
    await expect(buy).toContainText('₩30,000');
    const grid = await hero.evaluate((el) => ({ cols: getComputedStyle(el).gridTemplateColumns, gap: getComputedStyle(el).columnGap, width: el.clientWidth }));
    const gap = Math.min(64, Math.max(20, 1440 * 0.05));
    expect(grid.gap).toBe(`${gap}px`);
    const [left, right] = grid.cols.split(' ').map(parseFloat);
    expect(Math.abs(left - (grid.width - gap) * 0.4)).toBeLessThan(1);
    expect(Math.abs(right - (grid.width - gap) * 0.6)).toBeLessThan(1);
    // Editorial introduction (DEC-077) instead of the database description; rows still align and nothing is clipped.
    const intro = page.locator('[data-diary-intro]');
    await expect(intro).toHaveAttribute('data-diary-intro', '5year-dated-2027-2031');
    await expect(intro.getByRole('heading', { level: 2 })).toHaveText('오늘은 평범했지만,다섯 해 뒤에는 그리운 날일 테니까.');
    await expect(intro).toContainText('그날의 당신이 남아 있으면 충분하니까요.');
    await expect(intro.getByRole('list', { name: '이 다이어리의 구성' }).getByRole('listitem')).toHaveCount(3);
    await expect(page.locator('[data-diary-summary]')).toHaveText('날짜형 · 2027년 1월–2031년 12월 · 5년 · 디지털 다이어리 PDF');
    await expect(page.locator('main')).not.toContainText('TEST ONLY 긴 소개');
    await expectRows('editorial intro');
    const introSize = await intro.evaluate((el) => parseFloat(getComputedStyle(el.querySelector('p')!).fontSize));
    expect(introSize).toBeGreaterThanOrEqual(15); // readable body, not shrunk to fit
    // Compact swatches: published colours of exactly this edition, the selected one marked beyond colour (ring, check, name).
    await expect(swatches.locator('li')).toHaveCount(5);
    await expect(page.locator('[data-colour-name]')).toHaveText('로즈 베이지');
    await expect(swatches.locator('[aria-current="true"]')).toHaveText('로즈 베이지 (선택됨)');
    await expect(swatches.locator('[aria-current="true"] svg')).toHaveCount(1);
    await expect(swatches.locator('a svg')).toHaveCount(0);
    for (const link of await swatches.getByRole('link').all()) {
      const b = (await link.boundingBox())!;
      expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
    }
    expect((await swatches.getByRole('link').evaluateAll((list) => list.map((a) => a.getAttribute('href')))).sort())
      .toEqual(['sage', 'oatmeal', 'dusty_blue', 'aqua_2027'].map((c) => `/products/${slugOf(60, true, c)}`).sort());
    await expect(page.getByText('의 색상입니다')).toHaveCount(0);
    await expect(page.getByText('색상을 바꾸면')).toHaveCount(0);
    // Compact purchase: price and 구매하기 to the exact SKU; one short line; no seller card on the page, footer keeps it.
    await expect(buy.getByRole('link', { name: '구매하기' })).toHaveAttribute('href', `/checkout/${rose5}`);
    await expect(buy).toContainText('로그인한 뒤 이 색상의 주문서로 이어집니다.');
    await expect(page.locator('[data-seller-card]')).toHaveCount(0);
    await expect(page.locator('main')).not.toContainText('판매자 정보 · 문의');
    await expect(page.locator('footer')).toContainText('TEST ONLY 합성상점');
    await expect(page.locator('footer')).toContainText('000-00-00001');
    await page.screenshot({ path: info.outputPath('diary-hero-long-1440.png'), fullPage: true });

    // Keyboard: Tab reaches the swatches with a visible focus ring; Enter opens that colour's SKU; everything follows.
    const sage = swatches.getByRole('link', { name: '색상 세이지' });
    await sage.focus();
    await pressTab(page, { back: true });
    await pressTab(page);
    await expect(sage).toBeFocused();
    expect(await sage.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
    await page.keyboard.press('Enter');
    const sage5 = slugOf(60, true, 'sage');
    await expect(page).toHaveURL(`${app}/products/${sage5}`);
    await expect(page.locator('[data-colour-name]')).toHaveText('세이지');
    await expect(page.locator('[data-selected-colour]')).toHaveText('선택한 색상 세이지');
    await expect(buy.getByRole('link', { name: '구매하기' })).toHaveAttribute('href', `/checkout/${sage5}`);
    await expect(page.getByRole('list', { name: /내지 미리보기$/ }).locator('[data-exact-colour="true"]')).toHaveText(['고른 색상 · 세이지']);
    await expect(page.getByRole('list', { name: /내지 미리보기$/ }).locator('[data-exact-colour="false"]')).toHaveText(Array(5).fill('오트밀 색상 견본'));
    // The introduction belongs to the edition, not the colour: unchanged after the colour change.
    await expect(intro).toHaveAttribute('data-diary-intro', '5year-dated-2027-2031');
    await expect(intro).not.toContainText('세이지');
    // Long copy at a narrower desktop (the intro far taller than the cover): rows align, nothing clipped.
    await page.setViewportSize({ width: 1000, height: 800 });
    const narrow = await expectRows('narrow desktop');
    expect(narrow.intro.height).toBeGreaterThan(narrow.cover.height);
    await page.setViewportSize({ width: 1440, height: 900 });
    // Fallback: an edition with no reviewed copy keeps its database description (here a long one) in the same grid.
    await page.goto('/products/diary-000056');
    await expect(page.locator('[data-diary-intro]')).toHaveCount(0);
    await expect(page.locator('main')).toContainText('TEST ONLY 긴 소개 문단 9');
    await expect(page.getByRole('heading', { name: '내지 미리보기' })).toHaveCount(0);
    const fallback = await expectRows('fallback long description');
    expect(fallback.intro.height).toBeGreaterThan(fallback.cover.height);

    // Short introduction (shorter than the cover): its card fills the row, text stays at the top, rows align.
    await page.goto(`/products/${slugOf(6, false, 'oatmeal')}`);
    const short = await expectRows('short intro');
    expect(short.intro.height).toBeGreaterThanOrEqual(short.cover.height - 1);
    const introCard = cells.nth(1).locator('> *');
    expect(Math.abs((await introCard.boundingBox())!.height - short.intro.height)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath('diary-hero-short-1440.png'), fullPage: true });

    // Unavailable (published without a price): the truthful closed state in the purchase cell, rows still aligned.
    await page.goto(`/products/${slugOf(48, true, 'sage')}`);
    await expect(page.getByRole('heading', { name: '판매 준비 중' })).toBeVisible();
    await expect(buy).toHaveCount(0);
    await expect(page.getByRole('link', { name: '구매하기' })).toHaveCount(0);
    await expectRows('unavailable');
    // Partly published edition: only its published colours are offered.
    await page.goto(`/products/${slugOf(36, false, 'oatmeal')}`);
    await expect(swatches.locator('li')).toHaveCount(4);
    await expect(swatches.getByRole('link', { name: '색상 아쿠아 2027' })).toHaveCount(0);
    // The longest colour name, selected.
    await page.goto(`/products/${slugOf(60, true, 'aqua_2027')}`);
    await expect(page.locator('[data-colour-name]')).toHaveText('아쿠아 2027');
    await expectRows('aqua');
    // Single-year and six-month editions: their own copy, nothing about several years on one page.
    for (const [slug, key] of [[slugOf(6, false, 'sage'), '6month-undated'], [slugOf(12, true, 'oatmeal'), '1year-dated-2027']] as const) {
      await page.goto(`/products/${slug}`);
      await expect(intro).toHaveAttribute('data-diary-intro', key);
      await expect(intro).not.toContainText('같은 날짜');
      await expectRows(key);
    }

    // Phone (360 px, touch): cover → colour → introduction → purchase; natural heights; no overflow; tap a swatch.
    const touch = await browser.newContext({ baseURL: app, viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true });
    const phone = await touch.newPage();
    await watchPageErrors(phone, errors);
    await phone.goto(`/products/${rose5}`);
    await expect(phone.locator('[data-diary-buy]')).toBeVisible();
    const phoneCells = phone.locator('[data-diary-hero] > div');
    const ys = await phoneCells.evaluateAll((list) => list.map((el) => el.getBoundingClientRect().top));
    expect(ys[0]).toBeLessThan(ys[2]); // cover, then colour
    expect(ys[2]).toBeLessThan(ys[1]); // colour, then introduction
    expect(ys[1]).toBeLessThan(ys[3]); // introduction, then purchase
    for (const n of [1, 2, 3]) { // the cover cell is the usual padded frame
      const natural = await phoneCells.nth(n).evaluate((el) => [el.getBoundingClientRect().height, (el.firstElementChild as HTMLElement).getBoundingClientRect().height]);
      expect(Math.abs(natural[0] - natural[1]), `phone cell ${n} natural height`).toBeLessThanOrEqual(1);
    }
    expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await expect(phone.locator('[data-diary-intro]')).toHaveAttribute('data-diary-intro', '5year-dated-2027-2031');
    await phone.screenshot({ path: info.outputPath('diary-hero-360.png'), fullPage: true });
    await phone.locator('[data-diary-colours]').getByRole('link', { name: '색상 더스티 블루' }).tap();
    const blue5 = slugOf(60, true, 'dusty_blue');
    await expect(phone).toHaveURL(`${app}/products/${blue5}`);
    await expect(phone.locator('[data-colour-name]')).toHaveText('더스티 블루');
    await expect(phone.locator('[data-diary-buy]').getByRole('link', { name: '구매하기' })).toHaveAttribute('href', `/checkout/${blue5}`);
    expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await phone.goto(`/products/${slugOf(60, true, 'aqua_2027')}`);
    await expect(phone.locator('[data-colour-name]')).toHaveText('아쿠아 2027');
    expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await touch.close();
    expect(errors).toEqual([]);
  } finally {
    await context.close();
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('SERIES-STUDIO-01: Studio assigns exact series members and applies duration prices as previewed; stale previews and lost responses are safe (local mock)', async ({ browser }, info) => {
  test.setTimeout(240_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  const editions = seriesEditions();
  // Registered without a series (as after migration 12); diary-000001 published at 10,000. Plus a lookalike of
  // diary-000002 and a diary without a colour.
  const products = editions.map((e, i) => seriesProduct(e, i, { series: null, ...(i === 0 ? { status: 'published', price_krw: 10000 } : {}) }));
  products.push(seriesProduct({ ...editions[1], slug: 'diary-000056' }, 55, { series: null, title: 'TEST ONLY 다른 다이어리' }));
  products.push(seriesProduct({ ...editions[2], slug: 'diary-000057' }, 56, { series: null, colour: null, title: 'TEST ONLY 색상 없는 다이어리' }));
  await control({ shop: { addProducts: products } });
  try {
    // Signed out: the page needs Studio login.
    const anon = await (await browser.newContext()).request.get(`${app}/studio/products/series`, { maxRedirects: 0 });
    expect([anon.status(), anon.headers().location]).toEqual([307, '/login?next=%2Fstudio%2Fproducts%2Fseries']);
    const { context, page } = await operatorPage(browser, app, '/studio/products/series');
    await page.goto('/studio/products');
    await page.getByRole('link', { name: '다이어리 시리즈·가격' }).click();
    await expect(page).toHaveURL(`${app}/studio/products/series`);
    const membership = page.getByRole('list', { name: '시리즈 구성 요약' });
    await expect(membership).toContainText(/시리즈 전체 소속\s*0\D*넣을 수 있는 후보\s*54\D*확인 필요\s*3/);
    const blocked = page.getByRole('list', { name: '시리즈 확인 필요' });
    await expect(blocked).toContainText('diary-000002');
    await expect(blocked).toContainText('같은 선택지의 다른 상품: diary-000056');
    await expect(blocked).toContainText('diary-000057');
    await expect(blocked).toContainText('색상 없음');
    // Nothing happens without an explicit selection and confirmation.
    await page.getByRole('button', { name: '후보 54개 모두 선택' }).click();
    const add = page.getByRole('button', { name: '54개를 시리즈에 넣기' });
    await expect(add).toBeDisabled();
    await page.getByLabel(/선택한 54개 상품이 ‘하루를 모으는 다이어리’의 판이 맞는지 확인했습니다/).check();
    await add.click();
    await expect(page.getByRole('status').filter({ hasText: '54개 상품을 시리즈에 넣었습니다.' })).toBeVisible();
    await expect(membership).toContainText(/시리즈 전체 소속\s*54\D*넣을 수 있는 후보\s*0\D*확인 필요\s*3/);
    // diary-000002 and its lookalike stay out until the operator resolves the duplicate; nothing is guessed.
    let shop = (await mockState()).shop;
    expect(shop.shopProducts.filter((p: { series: string | null }) => p.series === 'coconenne-diary')).toHaveLength(54);
    expect(shop.shopProducts.filter((p: { status: string; category: string }) => p.status === 'published' && p.category === 'diary').map((p: { slug: string }) => p.slug)).toEqual(['diary-000001']);
    expect(shop.shopProducts.find((p: { slug: string }) => p.slug === 'diary-000003').price_krw).toBeNull(); // membership never prices

    // Price preview: exact targets with current and new prices; the approved table is prefilled.
    await expect(page.getByLabel('6개월 (원)')).toHaveValue('5000');
    await expect(page.getByLabel('5년 (원)')).toHaveValue('30000');
    await expect(page.getByRole('status', { name: '가격 미리보기 요약' })).toContainText(/대상 \(시리즈 전체\)\s*54\D*바뀜\s*53\D*그대로\s*1/);
    const preview = page.getByRole('list', { name: '가격 미리보기' });
    await expect(preview.getByRole('listitem').filter({ hasText: 'diary-000001' })).toContainText('₩10,000 (그대로)');
    await expect(preview.getByRole('listitem').filter({ hasText: 'diary-000055' })).toContainText('₩5,000');
    // A blank duration blocks applying.
    await page.getByLabel('3년 (원)').fill('');
    await expect(page.getByRole('status', { name: '가격 미리보기 요약' })).toContainText(/가격 없는 기간의 상품\s*10\s*적용할 수 없음/);
    await expect(page.getByRole('button', { name: /가격 \d+개 적용/ })).toHaveCount(0);
    await page.getByLabel('3년 (원)').fill('20000');
    await page.screenshot({ path: info.outputPath('studio-series-1440.png'), fullPage: true });
    // A lost response: the change is applied but the page hears an error; repeating the same request is safe.
    await control({ shop: { loseSeries: true } });
    await page.getByLabel(/위 54개 상품 가운데 53개의 가격 변경을 확인했습니다/).check();
    await page.getByRole('button', { name: '가격 53개 적용' }).click();
    await expect(page.getByRole('alert').filter({ hasText: /처리|확인/ })).toBeVisible();
    await page.getByRole('button', { name: '가격 53개 적용' }).click();
    await expect(page.getByRole('status').filter({ hasText: '이미 모두 이 가격이어서 바뀐 것이 없습니다.' })).toBeVisible();
    shop = (await mockState()).shop;
    const members = shop.shopProducts.filter((p: { series: string | null }) => p.series === 'coconenne-diary');
    expect(members.every((p: { duration_months: number; price_krw: number }) => p.price_krw === seriesPrice[p.duration_months])).toBe(true);
    expect(shop.shopProducts.filter((p: { status: string; category: string }) => p.status === 'published' && p.category === 'diary')).toHaveLength(1); // pricing never publishes
    expect(shop.shopProducts.find((p: { slug: string }) => p.slug === 'diary-000056').price_krw).toBeNull(); // not a member: untouched
    await expect(page.getByText('✓ 모든 상품이 이미 이 가격입니다.')).toBeVisible();
    // A stale preview: a price changed elsewhere after this page loaded; nothing is applied.
    await page.getByLabel('1년 (원)').fill('11000');
    await control({ shop: { patchProduct: { slug: 'diary-000003', price_krw: 9999 } } });
    await page.getByLabel(/개의 가격 변경을 확인했습니다/).check();
    await page.getByRole('button', { name: /가격 \d+개 적용/ }).click();
    await expect(page.getByRole('alert').filter({ hasText: '미리보기 이후 상품이나 가격이 바뀌었습니다. 아무것도 바꾸지 않았습니다.' })).toBeVisible();
    shop = (await mockState()).shop;
    expect(shop.shopProducts.find((p: { slug: string }) => p.slug === 'diary-000001').price_krw).toBe(10000);
    expect(shop.shopProducts.find((p: { slug: string }) => p.slug === 'diary-000003').price_krw).toBe(9999);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.reload();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.screenshot({ path: info.outputPath('studio-series-360.png'), fullPage: true });
    await context.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('PRODUCT-07: bytes sent is not success — “전송 완료 · 서버 응답 대기” until storage answers, verification only after it; a lost storage answer is resolved from the server (local mock)', async ({ browser }, info) => {
  test.setTimeout(120_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two', product: false } });
  const names = ['coconenne_1year_dated_2027_photo_sage', 'coconenne_1year_dated_2027_photo_oatmeal'];
  const root = info.outputPath('files');
  const write = (path: string, body: Buffer) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, body); return path; };
  const pdfs = names.map((n) => write(join(root, 'pdf', `${n}.pdf`), Buffer.from(`%PDF-1.4\n% TEST ONLY synthetic ${n}\n${'x'.repeat(200_000)}\n`)));
  const header = 'pdf_file,cover_file,category,duration_months,dated,year_from,year_to,month_from,month_to,colour,title,description,price_krw';
  const csv = [header, ...names.map((n, i) => [`${n}.pdf`, '', 'diary', 12, 'dated', 2027, 2027, 1, 12, i ? 'oatmeal' : 'sage', `TEST ONLY 전송 ${i + 1}`, 'TEST ONLY 소개', ''].join(','))].join('\r\n') + '\r\n';
  const csvPath = write(join(root, 'TEST-ack.csv'), Buffer.from(csv, 'utf8'));
  const registered = async () => (await mockState()).rpc.filter((call: { name: string }) => call.name === 'studio_register_asset').length;
  try {
    const { context, page } = await operatorPage(browser, app, '/studio/products/bulk');
    await page.goto('/studio/products/bulk');
    await page.getByLabel('CSV 불러오기').setInputFiles(csvPath);
    await page.getByLabel('PDF 여러 개').setInputFiles(pdfs);
    await page.getByRole('region', { name: '파일 맞추기' }).getByRole('button', { name: /이름이 정확히 같은 연결 모두 확인/ }).click();
    await page.getByRole('button', { name: '검토하기' }).click();
    await page.getByLabel(/표의 최종 값과 파일 연결을 모두 확인했습니다/).check();
    // Storage receives each PDF at once but answers only after 4 s.
    await control({ shop: { putDelayMs: 4000 } });
    await page.getByRole('button', { name: '준비 중 상태로 저장' }).click();
    const run = page.getByRole('region', { name: /C\. 등록 진행·결과/ });
    const steps = run.getByRole('list', { name: '현재 상품의 단계' });
    await expect(run.getByText('전송 완료 · 서버 응답 대기', { exact: true })).toBeVisible({ timeout: 30_000 });
    // Every byte is out, but nothing is reported as done: the PDF step stays current, verification has not begun,
    // nothing is registered and no product is complete.
    await expect(steps.locator('[aria-current="step"]')).toContainText('PDF 올리기');
    await expect(steps.locator('[aria-current="step"]')).toContainText('전송 완료 · 서버 응답 대기');
    await expect(steps.getByRole('listitem').filter({ hasText: '서버 검증' })).toHaveAttribute('data-state', 'waiting');
    await expect(run.getByRole('progressbar', { name: '파일 전송 완료, 서버 응답 대기' })).toBeVisible();
    await expect(run.getByRole('group', { name: '진행 상황' })).toContainText('완료 0');
    expect(await registered()).toBe(0);
    await page.screenshot({ path: info.outputPath('upload-awaiting-ack-1440.png') });
    // The next upload's answer is lost after storage keeps the object (decided when that request arrives).
    // WebKit accepts an answer that is cut off after its headers as complete, so there the connection ends before any answer.
    await control({ shop: { losePut: 1, losePutUnanswered: isWebKit(page) } });
    await expect(run.getByRole('heading', { name: /모두 등록됨/ })).toBeVisible({ timeout: 60_000 });
    await expect(run.getByRole('group', { name: '진행 상황' })).toContainText(runCounts(2, 0, 0, 0, 2));
    const shop = (await mockState()).shop;
    expect(shop.losePut).toBe(0); // the lost answer happened
    expect(shop.shopProducts.map((p: { slug: string; verified: boolean; asset: unknown }) => [p.slug, !!p.asset, p.verified]))
      .toEqual([['diary-000001', true, true], ['diary-000002', true, true]]);
    expect(shop.requests).toBe(2); // no duplicate product
    expect(await registered()).toBe(2); // one registered file version each: the lost upload was sent again, registered once
    // After the lost answer the run read the server's state (beyond the first read) before uploading again; storage
    // holds the earlier copy too (stored but never registered), so nothing was assumed from the lost answer.
    expect((await mockState()).rpc.filter((call: { name: string }) => call.name === 'studio_import_state').length).toBeGreaterThanOrEqual(2);
    expect(shop.objects.filter((entry: { key: string }) => entry.key.startsWith('paid-workbooks/')).length).toBe(3);
    await control({ shop: { putDelayMs: 0 } });
    await context.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('PRODUCT-03: 관리 opens a right-side edit drawer over the list; list state, focus, unsaved changes, busy saves, errors and mobile (local mock)', async ({ browser }, info) => {
  test.setTimeout(150_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cfc0f01f0005000201e221bc330000000049454e44ae426082', 'hex');
  try {
    const { context, page } = await operatorPage(browser, app, '/studio/products', { width: 1440, height: 560 });
    // Canonical order (DEC-072): filters first, then the period.
    const list = '/studio/products?category=handwriting&range=7d';
    await page.goto(list);
    const row = page.getByRole('row').filter({ hasText: '1월호' });
    // Compact list: readiness as a count with the full list for assistive technology; global conditions once.
    await expect(page.getByRole('region', { name: '모든 상품 공통 조건' })).toHaveCount(1);
    await expect(row.getByRole('cell').nth(3)).toContainText(/\d\/5/); // after the selection checkbox, status and price
    await expect(page.locator('table details')).toHaveCount(0); // no editor inside a table cell
    // Scrolled down, with the row's 관리 link in the middle of the viewport, so the click below never needs Playwright's
    // own scroll-into-view (at the very bottom the sticky header can cover it, depending on the engine's font metrics).
    await row.getByRole('link', { name: /관리$/ }).evaluate((link) => link.scrollIntoView({ block: 'center' }));
    const scrolled = await page.evaluate(() => window.scrollY);
    expect(scrolled).toBeGreaterThan(50);

    // Open: URL keeps the list state, the list stays underneath and does not move; background locked.
    const dialog = await openDrawer(row);
    // The edit route (DEC-072): /studio/products/<slug> with the list's filters; the default tab is not in the URL.
    await expect(page).toHaveURL(/\/studio\/products\/bimoji-monthly-01\?category=handwriting&range=7d$/);
    expect(new URL(page.url()).searchParams.get('category')).toBe('handwriting');
    expect(new URL(page.url()).searchParams.get('range')).toBe('7d');
    await expect(page.getByRole('table')).toBeAttached();
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');
    const box = (await dialog.boundingBox())!;
    expect(Math.round(box.width)).toBe(560);
    // Short related fields share a row and stay narrow; title and description span the drawer.
    const field = (label: string) => dialog.getByRole('textbox', { name: new RegExp(`^${label.replace(/[()]/g, '\\$&')}( \\*)?$`) }).boundingBox().then((b) => b!);
    const [month, year, order, title, description] = await Promise.all(['월호(월)', '연도', '표시 순서', '제목', '소개'].map(field));
    expect(Math.abs(month.y - year.y)).toBeLessThan(2);
    expect(year.x).toBeGreaterThan(month.x + month.width);
    for (const short of [month, year, order]) expect(short.width).toBeLessThanOrEqual(160);
    for (const wide of [title, description]) expect(wide.width).toBeGreaterThan(480);
    expect(Math.round(box.x + box.width)).toBe(1440); expect(Math.round(box.height)).toBe(560);
    await expect(dialog.getByRole('heading', { name: /1월호/, level: 2 })).toBeVisible();
    await expect(dialog.getByRole('button', { name: '닫기' })).toBeVisible();
    await expect(dialog.getByRole('tab')).toHaveText(['기본 정보', '이미지·미리보기', 'PDF·검증', '공개 설정']);
    await expect(dialog.getByRole('tab', { name: '기본 정보' })).toBeFocused();
    await expect(dialog.getByLabel('소개')).toHaveJSProperty('tagName', 'TEXTAREA');
    await expect(dialog.getByRole('button', { name: '상품 주소 복사' })).toBeVisible();
    // Keyboard: arrows/Home/End move between tabs; Tab stays inside the drawer.
    await page.keyboard.press('ArrowRight');
    await expect(dialog.getByRole('tab', { name: '이미지·미리보기' })).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('End');
    await expect(dialog.getByRole('tab', { name: '공개 설정' })).toBeFocused();
    await expect(page).toHaveURL(/tab=publish/);
    await page.keyboard.press('Home');
    await dialog.getByRole('button', { name: '닫기' }).focus();
    await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('dialog'))).toBe(true);
    await expect(dialog.getByRole('button', { name: '정보 저장' })).toBeFocused(); // wrapped to the last control (footer)
    await page.keyboard.press('Tab');
    await expect(dialog.getByRole('button', { name: '닫기' })).toBeFocused();
    // The save control stays visible while the body scrolls.
    await dialog.locator('[role="tabpanel"]:not([hidden])').evaluate((node) => node.parentElement!.scrollTo(0, 9999));
    await expect(dialog.getByRole('button', { name: '정보 저장' })).toBeInViewport();
    await page.screenshot({ path: info.outputPath('drawer-basic-1440.png') });

    // Unsaved changes: Escape asks first; Escape again keeps editing; discard closes and restores focus.
    await dialog.getByLabel('제목').fill('바뀐 제목 (저장 안 함)');
    await page.keyboard.press('Escape');
    const confirm = dialog.getByRole('alertdialog', { name: '저장하지 않은 변경이 있습니다.' });
    await expect(confirm).toBeVisible();
    await expect(confirm.getByRole('button', { name: '계속 편집' })).toBeFocused();
    await page.screenshot({ path: info.outputPath('drawer-unsaved-1440.png') });
    await page.keyboard.press('Escape');
    await expect(confirm).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('제목')).toHaveValue('바뀐 제목 (저장 안 함)');
    await dialog.getByRole('button', { name: '닫기' }).click();
    await confirm.getByRole('button', { name: '변경 버리고 닫기' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(`${app}${list}`);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe('hidden');
    await expect(row.getByRole('link', { name: /관리$/ })).toBeFocused();
    expect((await mockState()).shop.shopProducts.find((p: { slug: string }) => p.slug === 'bimoji-monthly-01').title).not.toContain('바뀐 제목');

    // A chosen but not uploaded file is also an unsaved change; a clean drawer closes on a backdrop click.
    let drawer = await openDrawer(row, '이미지·미리보기');
    await drawer.getByLabel('표지 이미지').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: png });
    await page.mouse.click(200, 300); // backdrop
    await expect(drawer.getByRole('alertdialog')).toBeVisible();
    await drawer.getByRole('button', { name: '변경 버리고 닫기' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Every later opening and closing leaves the list as it was, too: same place, focus on the link, no new history entry.
    const entries = await page.evaluate(() => history.length);
    drawer = await openDrawer(row);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
    await page.mouse.click(200, 300);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(row.getByRole('link', { name: /관리$/ })).toBeFocused();
    expect(await page.evaluate(() => [window.scrollY, history.length])).toEqual([scrolled, entries]);

    // Save: a slow server action cannot be dismissed; the drawer stays open on its tab with the outcome,
    // and the list keeps its filters and scroll position.
    drawer = await openDrawer(row, '공개 설정');
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route('**/studio/products**', async (route) => {
      if (route.request().method() === 'POST') await held;
      await route.continue();
    });
    await drawer.getByLabel('가격(원)').fill('1,800');
    await drawer.getByRole('button', { name: '가격 저장' }).click();
    await expect(drawer.getByRole('button', { name: '처리 중…' })).toBeVisible();
    await page.keyboard.press('Escape');
    await dialog.getByRole('button', { name: '닫기' }).click();
    await expect(drawer.getByText('저장 또는 올리기가 끝날 때까지 닫을 수 없습니다.')).toBeVisible();
    await expect(drawer).toBeVisible();
    release();
    await expect(drawer.getByRole('status').filter({ hasText: '가격을 저장했습니다' })).toBeVisible({ timeout: 15_000 });
    await page.unroute('**/studio/products**');
    expect((await mockState()).shop.shopProducts.find((p: { slug: string }) => p.slug === 'bimoji-monthly-01').price_krw).toBe(1800);
    const after = new URL(page.url());
    expect([after.pathname, after.searchParams.get('tab'), after.searchParams.get('category'), after.searchParams.get('range'), after.searchParams.get('saved')])
      .toEqual(['/studio/products/bimoji-monthly-01', 'publish', 'handwriting', '7d', 'price']);
    await expect(drawer.getByRole('tab', { name: '공개 설정' })).toHaveAttribute('aria-selected', 'true');
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
    await expect(row.getByRole('cell').nth(2)).toContainText('₩1,800'); // the list behind is refreshed
    // Closing after a save loads the list again: no placeholder takes its place, so position and focus stay.
    await drawer.getByRole('button', { name: '닫기' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(`${app}${list}`);
    await expect(row.getByRole('link', { name: /관리$/ })).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
    drawer = await openDrawer(row, '공개 설정');
    // A refused save is explained inside the drawer, which stays open with the typed value.
    await drawer.getByLabel('가격(원)').fill('abc');
    await drawer.getByRole('button', { name: '가격 저장' }).click();
    await expect(drawer.getByRole('alert')).toContainText('가격');
    await expect(drawer).toBeVisible();
    // Readiness in the drawer links to the tab that fixes it.
    await page.setViewportSize({ width: 1440, height: 900 });
    // An old ?edit= link still opens the drawer: it is replaced by the canonical edit route.
    await page.goto('/studio/products?category=handwriting&edit=bimoji-monthly-01&tab=publish');
    await expect(page).toHaveURL(/\/studio\/products\/bimoji-monthly-01\?category=handwriting&tab=publish$/);
    drawer = page.getByRole('dialog');
    await expect(drawer.getByRole('region', { name: '공개 준비' })).toContainText('구매 안내');
    await page.screenshot({ path: info.outputPath('drawer-publish-1440.png') });
    await drawer.getByRole('button', { name: '닫기' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(`${app}/studio/products?category=handwriting`); // the drawer goes first, the address follows

    // Mobile: full screen, header and footer visible, body scrolls, no sideways overflow.
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(list);
    drawer = await openDrawer(page.getByRole('row').filter({ hasText: '1월호' }));
    const mobile = (await drawer.boundingBox())!;
    expect([Math.round(mobile.x), Math.round(mobile.width), Math.round(mobile.height)]).toEqual([0, 360, 740]);
    await expect(drawer.getByRole('button', { name: '닫기' })).toBeInViewport();
    await expect(drawer.getByRole('button', { name: '정보 저장' })).toBeInViewport();
    expect(await drawer.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    await page.screenshot({ path: info.outputPath('drawer-basic-360.png') });
    await drawer.getByRole('tab', { name: '공개 설정' }).click();
    await page.screenshot({ path: info.outputPath('drawer-publish-360.png') });

    // Review pass: every tab and the discard confirmation at each width; tabs fit or scroll, nothing overflows.
    // TEST ONLY: a long unbroken title and a diary with every field filled, to prove wrapping at each width.
    await control({ shop: { patchProduct: { slug: 'bimoji-monthly-01', category: 'diary', issue_month: null,
      title: '합성 다이어리 TEST ONLY 아주긴제목이줄바꿈없이이어지는경우에도드로어밖으로넘치지않아야합니다ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
      dated: true, duration_months: 12, year_from: 2027, month_from: 1, year_to: 2027, month_to: 12, colour: '세이지 그린 (아주 연한 녹색 계열)' } } });
    for (const viewport of [{ width: 1440, height: 900 }, { width: 1280, height: 800 }, { width: 360, height: 740 }]) {
      await page.setViewportSize(viewport);
      await page.goto(list.replace('/studio/products?', '/studio/products/bimoji-monthly-01?'));
      const review = page.getByRole('dialog');
      await review.evaluate((node) => Promise.all(node.getAnimations().map((animation) => animation.finished)));
      expect(Math.round((await review.boundingBox())!.width)).toBe(Math.min(560, viewport.width));
      expect(await review.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
      const tabs = review.getByRole('tablist');
      const fits = await tabs.evaluate((node) => node.scrollWidth <= node.clientWidth + 1);
      if (!fits) expect(await tabs.evaluate((node) => getComputedStyle(node).overflowX)).toBe('auto');
      for (const name of ['기본 정보', '이미지·미리보기', 'PDF·검증', '공개 설정']) {
        await review.getByRole('tab', { name }).click();
        await expect(review.getByRole('tab', { name })).toBeInViewport();
        // The active tab is fully inside the (possibly scrolled) tab strip.
        expect(await review.getByRole('tab', { name }).evaluate((tab) => { const strip = tab.parentElement!.getBoundingClientRect(), own = tab.getBoundingClientRect();
          return own.left >= strip.left - 1 && own.right <= strip.right + 1; })).toBe(true);
        // Nothing in the drawer body scrolls sideways (long titles, URLs, upload controls, diary fields wrap).
        expect(await review.locator('[role="tabpanel"]:not([hidden])').evaluate((panel) => panel.parentElement!.scrollWidth <= panel.parentElement!.clientWidth + 1)).toBe(true);
        expect(await review.evaluate((node) => [...node.querySelectorAll<HTMLElement>('[role="tabpanel"]:not([hidden]) *')].every((child) => child.getBoundingClientRect().right <= node.getBoundingClientRect().right + 1))).toBe(true);
        await page.screenshot({ path: info.outputPath(`review-${viewport.width}-${name.replace(/[^가-힣A-Z]/g, '')}.png`) });
      }
      await review.getByRole('tab', { name: '기본 정보' }).click();
      await expect(review.getByLabel('끝 월')).toBeVisible();
      await review.getByLabel('표시 순서').fill('7');
      await review.getByRole('button', { name: '닫기' }).click();
      await expect(review.getByRole('alertdialog')).toBeVisible();
      await page.screenshot({ path: info.outputPath(`review-${viewport.width}-discard.png`) });
      await review.getByRole('button', { name: '변경 버리고 닫기' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page).toHaveURL(`${app}${list}`);
    }
    await context.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('CATALOG-03: categories in Studio settings; /diaries and /products from the database; old routes, drafts, canonical URLs and the FUMIUNE page unchanged (local mock)', async ({ browser, request }, info) => {
  test.setTimeout(120_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  try {
    // Signed out: /diaries is an honest empty list; the old routes still work; /products for an issue redirects to /books.
    const diaries = await request.get(`${app}/diaries`);
    expect(diaries.status()).toBe(200);
    expect(await diaries.text()).toContain('아직 공개한 다이어리가 없습니다');
    for (const path of ['/books', '/books/bimoji-monthly-01', '/free-workbook', '/fonts/fumiune']) expect((await request.get(`${app}${path}`)).status(), path).toBe(200);
    const moved = await request.get(`${app}/products/bimoji-monthly-01`, { maxRedirects: 0 });
    expect([moved.status(), moved.headers().location]).toEqual([308, '/books/bimoji-monthly-01']);
    expect((await request.get(`${app}/products/diary-000001`)).status()).toBe(404);
    const issueHtml = await (await request.get(`${app}/books/bimoji-monthly-01`)).text();
    expect(issueHtml).toContain('<link rel="canonical" href="https://coconenne.net/books/bimoji-monthly-01"'); // DEC-087
    expect(await (await request.get(`${app}/fonts/fumiune`)).text()).not.toContain('계좌이체로 주문'); // brand page, not a product

    // Studio → 설정 → 상품 분류: add, refuse duplicates, archive; codes lock once used.
    const { context, page } = await operatorPage(browser, app, '/studio/settings/categories');
    await page.goto('/studio/settings/categories');
    await expect(page.getByRole('navigation', { name: '설정 메뉴' }).getByRole('link', { name: '상품 분류' })).toHaveAttribute('aria-current', 'page');
    const add = page.getByRole('region', { name: /분류 추가/ });
    await add.getByLabel('이름').fill('합성 스티커');
    await add.getByLabel('코드').fill('sticker');
    await add.getByRole('button', { name: '분류 추가' }).click();
    await expect(page.getByRole('status').filter({ hasText: '분류를 추가했습니다' })).toBeVisible();
    await add.getByLabel('이름').fill('중복');
    await add.getByLabel('코드').fill('sticker');
    await add.getByRole('button', { name: '분류 추가' }).click();
    await expect(page.locator('main').getByRole('alert')).toContainText('이미 있는 분류 코드');
    const diaryItem = page.getByRole('listitem').filter({ has: page.locator('code', { hasText: /^diary$/ }) });
    await diaryItem.getByText('정보 수정').click();
    await expect(diaryItem.getByLabel('코드')).toHaveAttribute('readonly', '');
    await expect(diaryItem.getByRole('button', { name: '삭제' })).toHaveCount(0);
    const sticker = page.getByRole('listitem').filter({ has: page.locator('code', { hasText: /^sticker$/ }) });
    await sticker.getByRole('button', { name: '보관' }).click();
    await expect(page.getByRole('status').filter({ hasText: '분류를 보관했습니다' })).toBeVisible();
    await page.screenshot({ path: info.outputPath('studio-categories-1440.png'), fullPage: true });
    // An archived category is not offered for new products.
    await page.goto('/studio/products/new');
    await expect(page.getByLabel('분류').locator('option', { hasText: '합성 스티커' })).toHaveCount(0);

    // A diary product, published with everything ready, appears on /diaries and at /products/<slug>.
    await page.getByLabel('분류').selectOption('diary');
    await page.getByLabel('제목').fill('합성 다이어리 2027');
    await page.getByLabel('가격(원)').fill('3000');
    await page.getByLabel('소개').fill('TEST ONLY 다이어리 소개');
    await page.getByLabel('날짜').selectOption('dated');
    await page.getByLabel('시작 연도').fill('2027');
    await page.getByLabel('색상').fill('합성 베이지');
    await page.getByRole('button', { name: '검토하기' }).click();
    await page.getByLabel(/표의 최종 값과 파일 연결을 모두 확인했습니다/).check();
    await page.getByRole('button', { name: '준비 중 상태로 저장' }).click();
    await expect(page.getByText(`${app}/products/diary-000001`)).toBeVisible();
    // Synthetic cover path and verified file, set directly in the mock (TEST ONLY), then published in Studio.
    const shop = (await mockState()).shop;
    const diary = shop.shopProducts.find((p: { slug: string }) => p.slug === 'diary-000001');
    expect(diary.status).toBe('draft');
    await control({ shop: { patchProduct: { slug: 'diary-000001', cover_path: '/covers/bimoji-monthly-02.jpg', verified: true,
      asset: { id: '2c2c2c2c-0000-4000-8000-00000000c009', object_path: 'test/synthetic.pdf', byte_length: 1, sha256: 'a'.repeat(64) } } } });
    expect((await request.get(`${app}/diaries`)).ok()).toBe(true);
    expect(await (await request.get(`${app}/diaries`)).text()).not.toContain('합성 다이어리 2027'); // still a draft
    await page.goto('/studio/products?category=diary');
    const row = page.getByRole('row').filter({ hasText: '합성 다이어리 2027' });
    const drawer = await openDrawer(row, '공개 설정');
    await drawer.getByRole('button', { name: '공개로 변경' }).click();
    await expect.poll(async () => (await mockState()).shop.shopProducts.find((p: { slug: string }) => p.slug === 'diary-000001').status).toBe('published');
    for (const viewport of [{ width: 1440, height: 900 }, { width: 360, height: 740 }]) {
      await page.setViewportSize(viewport);
      await page.goto('/diaries');
      await expect(page.getByRole('link', { name: /합성 다이어리 2027/ })).toContainText('₩3,000');
      await expect(page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '교재와 다이어리', includeHidden: true })).toHaveAttribute('aria-current', 'true');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      await page.screenshot({ path: info.outputPath(`diaries-${viewport.width}.png`), fullPage: true });
      await page.goto('/products/diary-000001');
      await expect(page.getByRole('heading', { name: '합성 다이어리 2027', level: 1 })).toBeVisible();
      await expect(page.getByText('날짜형 · 2027년')).toBeVisible();
      await expect(page.getByText('색상 합성 베이지')).toBeVisible();
      await expect(page.locator('[data-diary-buy]').getByRole('link', { name: '구매하기' })).toHaveAttribute('href', '/checkout/diary-000001');
      await expect(page.getByRole('heading', { name: '계좌이체로 주문' })).toHaveCount(0); // the order form is on the checkout page
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      await page.screenshot({ path: info.outputPath(`product-diary-${viewport.width}.png`), fullPage: true });
    }
    // A diary is ordered on its checkout page (DEC-075) with the same form and checks; errors come back to that page.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('[data-diary-buy]').getByRole('link', { name: '구매하기' }).click();
    await expect(page).toHaveURL(`${app}/checkout/diary-000001`);
    const form = page.locator('form', { has: page.getByRole('heading', { name: '입금 정보' }) });
    await form.getByRole('radio', { name: '테스트은행' }).check();
    await form.getByLabel('입금자명').fill('합성 입금자');
    await form.getByRole('checkbox').check();
    await form.locator('input[name="expectedPrice"]').evaluate((input: HTMLInputElement) => { input.value = '1'; });
    await form.getByRole('button', { name: '₩3,000 주문하기' }).click();
    await expect(page).toHaveURL(`${app}/checkout/diary-000001?error=CN_PRICE_CHANGED`);
    await form.getByRole('radio', { name: '테스트은행' }).check();
    await form.getByLabel('입금자명').fill('합성 입금자');
    await form.getByRole('checkbox').check();
    await form.getByRole('button', { name: '₩3,000 주문하기' }).click();
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
    await expect(page.locator('main')).toContainText('합성 다이어리 2027');
    // The old /books/<slug> form of a published database product redirects to its canonical page.
    const old = await request.get(`${app}/books/diary-000001`, { maxRedirects: 0 });
    expect([old.status(), old.headers().location]).toEqual([308, '/products/diary-000001']);
    await context.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('NOTIFY-01: “입금했습니다” notifies the operator once via Telegram (mock); the button opens the exact order through login and MFA; failures, retry, confirmation, 360 px (local mock)', async ({ browser }, info) => {
  test.setTimeout(180_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  const { totp } = await import('./support/totp.mjs');
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], storage: [], shop: 'reset',
    telegramCalls: [], telegramMode: 'outage' });
  await control({ shop: { seed: 'two' } });
  try {
    // The synthetic customer (the mock has one Google identity; operator rights come later) places an order.
    const customer = await browser.newContext({ baseURL: app, viewport: { width: 1440, height: 900 } });
    const page = await customer.newPage();
    await page.goto('/login?next=%2Fbooks%2Fbimoji-monthly-01');
    await page.getByRole('button', { name: 'Google로 계속하기' }).click();
    await page.waitForURL(`${app}/books/bimoji-monthly-01`);
    const form = page.locator('form', { has: page.getByRole('heading', { name: '계좌이체로 주문' }) });
    await form.getByRole('radio', { name: '테스트은행' }).check();
    await form.getByLabel('입금자명').fill('합성 입금자');
    await form.getByRole('checkbox').check();
    await form.getByRole('button', { name: '₩1,500 주문하기' }).click();
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
    const orderId = page.url().split('/').at(-1)!;
    const orderNumber = (await mockState()).shop.shopOrders[0].order_number as string;

    // Two tabs press “입금했습니다” at the same moment while Telegram is down: one notice, one send attempt.
    const second = await customer.newPage();
    await second.goto(`/orders/${orderId}`);
    await Promise.all([page.getByRole('button', { name: '입금했습니다' }).click(), second.getByRole('button', { name: '입금했습니다' }).click()]);
    for (const tab of [page, second]) {
      await expect(tab.getByText('입금 알림을 받았습니다')).toBeVisible();
      await expect(tab.locator('main')).not.toContainText(/텔레그램|Telegram|전송|운영자에게 알렸/);
      await expect(tab.locator('main').getByRole('alert')).toHaveCount(0); // the delivery failure is not the customer's error
    }
    let state = await mockState();
    expect(state.telegramCalls).toHaveLength(1);
    expect(state.shop.notifications[orderId]).toMatchObject({ state: 'failed', attempts: 1, last_error: 'api_502' });
    expect(state.shop.shopOrders[0]).toMatchObject({ status: 'awaiting_payment' });
    expect(state.shop.shopOrders[0].transfer_reported_at).toBeTruthy();
    // Message content: label, reference, title, amount and one URL button; nothing about the customer or bank.
    const call = state.telegramCalls[0];
    expect(call).toMatchObject({ tokenOk: true, chatOk: true, parse_mode: null, keys: ['chat_id', 'link_preview_options', 'reply_markup', 'text'] });
    expect(call.text.split('\n')[0]).toBe('입금 확인 요청 · 실제 입금 확인 전');
    for (const text of [`주문 ${orderNumber}`, '상품 365일 일본어 바른 글씨 습관 — 1월호', '금액 ₩1,500']) expect(call.text).toContain(text);
    for (const text of ['합성 입금자', '테스트은행', '000-0000-0001', '합성 예금주', 'reader@example.test', 'Synthetic Google User', '/api/', 'sb_', 'TEST_ONLY']) {
      expect(call.text).not.toContain(text);
    }
    const button = `${app}/studio/orders/${orderId}`;
    expect(call.reply_markup).toEqual({ inline_keyboard: [[{ text: '스튜디오에서 주문 확인', url: button }]] });

    // Unauthorized: signed out -> login with the exact order kept; signed in without a grant -> 403, no order data.
    const signedOut = await browser.newContext({ baseURL: app });
    const anon = await signedOut.newPage();
    const anonResponse = await anon.request.get(button, { maxRedirects: 0 });
    expect(anonResponse.status()).toBe(307);
    expect(anonResponse.headers().location).toContain(`/login?next=${encodeURIComponent(`/studio/orders/${orderId}`)}`);
    const denied = await page.goto(button);
    expect(denied?.status()).toBe(403);
    await expect(page.locator('body')).not.toContainText(orderNumber);
    await expect(page.locator('body')).not.toContainText('합성 입금자');
    const deniedList = await page.goto('/studio/orders');
    expect(deniedList?.status()).toBe(403);

    // The operator taps the button on a phone (360 px), signed out: Google login, then MFA, then the exact order.
    await control({ grant: { enroll_until: new Date(Date.now() + 30 * 60_000).toISOString(), revoked: false } });
    const phone = await browser.newContext({ baseURL: app, viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
    const op = await phone.newPage();
    await op.goto(button);
    await expect(op).toHaveURL((url) => url.pathname === '/login' && url.searchParams.get('next') === `/studio/orders/${orderId}`);
    await op.getByRole('button', { name: 'Google로 계속하기' }).click();
    await expect(op).toHaveURL((url) => url.pathname === '/studio/mfa' && url.searchParams.get('next') === `/studio/orders/${orderId}`);
    await op.getByLabel('인증 앱 이름').fill('notify phone');
    await op.getByRole('button', { name: '인증 앱 등록 시작' }).click();
    const secret = (await op.getByTestId('totp-secret').innerText()).trim();
    await op.getByLabel('인증 앱의 6자리 코드').fill(totp(secret));
    await op.getByRole('button', { name: '등록 확인' }).click();
    await expect(op).toHaveURL(button);
    await expect(op.getByRole('heading', { level: 1 })).toContainText(orderNumber);
    const facts = op.getByRole('region', { name: '주문 정보' });
    for (const text of [orderNumber, '365일 일본어 바른 글씨 습관 — 1월호', '₩1,500', '입금 대기', '테스트은행', '합성 입금자', '(확인 아님)']) await expect(facts).toContainText(text);
    const notice = op.getByRole('region', { name: '운영자 알림 (텔레그램)' });
    await expect(notice).toContainText('알림 실패');
    await expect(notice).toContainText('텔레그램 서버 오류 (받았을 수도 있음)');
    await expect(notice).toContainText('같은 알림이 두 번 올 수 있습니다');
    await expect(notice).toContainText('텔레그램 알림 사용 중');
    await expect(op.locator('main')).not.toContainText('KST KST');
    expect(await op.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await op.screenshot({ path: info.outputPath('studio-order-360.png'), fullPage: true });

    // Retry while Telegram answers too slowly: bounded wait, recorded as an uncertain failure.
    await control({ telegramMode: 'slow' });
    const started = Date.now();
    await notice.getByRole('button', { name: '다시 보내기' }).click();
    await expect(op.getByRole('status').filter({ hasText: '알림을 보내지 못했습니다' })).toBeVisible();
    expect(Date.now() - started).toBeLessThan(15_000);
    await expect(notice).toContainText('응답 시간 초과 (텔레그램이 받았을 수도 있음)');
    state = await mockState();
    expect(state.telegramCalls).toHaveLength(2);
    expect(state.shop.notifications[orderId]).toMatchObject({ state: 'failed', attempts: 2, last_error: 'timeout' });

    // A send that never recorded its outcome (lease passed): shown as unknown, retry offered with the duplicate warning.
    await control({ telegramMode: 'ok', shop: { patchNotification: { order: orderId, set: { state: 'attempted', lease_until: new Date(Date.now() - 1000).toISOString() } } } });
    await op.reload();
    await expect(notice).toContainText('결과 불명');
    await expect(notice).toContainText('같은 알림이 두 번 올 수 있습니다');
    await notice.getByRole('button', { name: '다시 보내기' }).click();
    await expect(op.getByRole('status').filter({ hasText: '텔레그램이 알림을 받았습니다.' })).toBeVisible();
    await expect(notice).toContainText('텔레그램 전송됨');
    await expect(notice).toContainText('읽음 확인은 아님');
    await expect(notice.getByRole('button')).toHaveCount(0);
    state = await mockState();
    expect(state.telegramCalls).toHaveLength(3);
    expect(state.shop.notifications[orderId]).toMatchObject({ state: 'provider_accepted', attempts: 3 });
    // Telegram does not confirm anything: the order still awaits payment.
    expect(state.shop.shopOrders[0].status).toBe('awaiting_payment');

    // Reloading or revisiting never sends again.
    await op.reload();
    expect((await mockState()).telegramCalls).toHaveLength(3);

    // The order list links to the exact order and shows the delivery state for open problems only.
    await op.setViewportSize({ width: 1440, height: 900 });
    await op.goto('/studio/orders?status=awaiting_payment&open=1');
    const row = op.getByRole('row').filter({ hasText: orderNumber });
    await expect(row).not.toContainText('텔레그램');
    await row.getByRole('link', { name: `주문 ${orderNumber} 상세` }).click();
    await expect(op).toHaveURL(button);
    await op.screenshot({ path: info.outputPath('studio-order-1440.png'), fullPage: true });

    // Payment is confirmed only here, against the bank record; the page returns to the same order.
    const confirm = op.getByRole('region', { name: '입금 확인' });
    await confirm.getByLabel('입금 확인 참조').fill('bank-ref-synthetic');
    await confirm.getByLabel('통장에 실제로 들어온 금액(원)').fill('1000');
    await confirm.getByRole('checkbox').check();
    await confirm.getByRole('button', { name: '입금 확인' }).click();
    await expect(op.locator('main').getByRole('alert')).toContainText('주문 금액과 다릅니다');
    await expect(op).toHaveURL((url) => url.pathname === `/studio/orders/${orderId}`);
    await confirm.getByLabel('입금 확인 참조').fill('bank-ref-synthetic');
    await confirm.getByLabel('통장에 실제로 들어온 금액(원)').fill('1,500');
    await confirm.getByRole('checkbox').check();
    await confirm.getByRole('button', { name: '입금 확인' }).click();
    await expect(op.getByRole('status').filter({ hasText: '입금 확인을 기록했습니다.' })).toBeVisible();
    await expect(op).toHaveURL(`${button}?saved=confirmed`);
    await expect(facts).toContainText('입금 확인');
    await expect(op.getByRole('region', { name: '입금 확인' })).toHaveCount(0);
    expect((await mockState()).shop.shopOrders[0].status).toBe('paid');
    await op.setViewportSize({ width: 360, height: 740 });
    expect(await op.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await op.screenshot({ path: info.outputPath('studio-order-paid-360.png'), fullPage: true });

    // A revoked grant closes the order view again.
    await control({ grant: { enroll_until: null, revoked: true } });
    expect((await op.goto(button))?.status()).toBe(403);
    for (const context of [customer, signedOut, phone]) await context.close();
    expect((await mockState()).telegramCalls).toHaveLength(3);
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true, telegramCalls: [], telegramMode: 'ok' });
  }
});

test('NOTIFY-02: without Telegram settings the notice is recorded, nothing is sent, and Studio shows a queued notification (local mock, port 3278)', async ({ browser }, info) => {
  test.setTimeout(120_000);
  const app = 'http://127.0.0.1:3278';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], storage: [], shop: 'reset',
    telegramCalls: [], telegramMode: 'ok' });
  await control({ shop: { seed: 'two' } });
  try {
    const { context, page } = await operatorPage(browser, app, '/books/bimoji-monthly-01');
    await page.goto('/books/bimoji-monthly-01');
    const form = page.locator('form', { has: page.getByRole('heading', { name: '계좌이체로 주문' }) });
    await form.getByRole('radio', { name: '예시뱅크' }).check();
    await form.getByLabel('입금자명').fill('합성 입금자');
    await form.getByRole('checkbox').check();
    await form.getByRole('button', { name: '₩1,500 주문하기' }).click();
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
    const orderId = page.url().split('/').at(-1)!;
    await page.getByRole('button', { name: '입금했습니다' }).click();
    await expect(page.getByText('입금 알림을 받았습니다')).toBeVisible();
    let state = await mockState();
    expect(state.telegramCalls).toHaveLength(0);
    expect(state.shop.notificationCalls).toHaveLength(0); // not even claimed
    expect(state.shop.notifications[orderId]).toMatchObject({ state: 'queued', attempts: 0 });

    await page.goto('/studio/orders?status=awaiting_payment&open=1');
    await expect(page.getByRole('row').filter({ hasText: '365일' })).toContainText('텔레그램 미전송');
    await page.goto(`/studio/orders/${orderId}`);
    const notice = page.getByRole('region', { name: '운영자 알림 (텔레그램)' });
    await expect(notice).toContainText('알림 대기');
    await expect(notice).toContainText('텔레그램 알림이 설정되지 않았습니다 (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID).');
    await notice.getByRole('button', { name: '지금 보내기' }).click();
    await expect(page.getByRole('status').filter({ hasText: '텔레그램 알림이 설정되지 않아 보내지 않았습니다' })).toBeVisible();
    state = await mockState();
    expect(state.telegramCalls).toHaveLength(0);
    expect(state.shop.notifications[orderId]).toMatchObject({ state: 'queued', attempts: 0 });
    await page.screenshot({ path: info.outputPath('studio-order-unconfigured-1440.png'), fullPage: true });
    // Commerce keeps working: payment confirmation from the same page.
    const confirm = page.getByRole('region', { name: '입금 확인' });
    await confirm.getByLabel('입금 확인 참조').fill('bank-ref-synthetic');
    await confirm.getByLabel('통장에 실제로 들어온 금액(원)').fill('1500');
    await confirm.getByRole('checkbox').check();
    await confirm.getByRole('button', { name: '입금 확인' }).click();
    await expect(page.getByRole('status').filter({ hasText: '입금 확인을 기록했습니다.' })).toBeVisible();
    expect((await mockState()).shop.shopOrders[0].status).toBe('paid');
    await context.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true, telegramCalls: [] });
  }
});

test('SELLER-01: Studio 판매자·고객지원 — operator-only editor with preview; only saved values go public (footer, purchase, order); validation, stale and failure states; snapshots untouched; 360 px (local mock)', async ({ browser, request }, info) => {
  test.setTimeout(180_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  // Synthetic details (TEST ONLY; not a real business, person, number or address).
  const typed = {
    business_name: '합성상점  코코', representative: '합성 대표자', business_number: '0000000001', mail_order_number: '제0000-합성-00001호',
    registration_authority: '합성구청', address: '합성시 예시구 테스트로 1', support_phone: '020000001', support_email: 'help@example',
    support_hours: '합성 응대 시간 문구', confirmation_timing: '합성 입금 확인 안내 문구',
  };
  const labels: Record<string, string> = {
    business_name: '상호', representative: '대표자', business_number: '사업자등록번호', mail_order_number: '통신판매업 신고번호',
    registration_authority: '신고 기관', address: '사업장 주소', support_phone: '고객 문의 전화', support_email: '고객 문의 이메일',
    support_hours: '문의 응대 시간 · 한국어', confirmation_timing: '입금 확인 시점 안내 (선택)',
  };
  const publicFooter = async () => (await (await request.get(`${app}/books`)).text());
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  try {
    // Before anything is saved: an honest placeholder in the footer, no seller card, nothing invented.
    expect(await publicFooter()).toContain('판매자 정보 (준비중)');
    expect(await (await request.get(`${app}/books/bimoji-monthly-01`)).text()).not.toContain('판매자 정보 · 문의');
    // The editor is operator-only: signed out it redirects to login with the exact return path.
    const out = await request.get(`${app}/studio/settings/seller`, { maxRedirects: 0 });
    expect([out.status(), out.headers().location]).toEqual([307, '/login?next=%2Fstudio%2Fsettings%2Fseller']);

    const { context, page } = await operatorPage(browser, app, '/studio/settings/seller');
    // “상호” is also part of “영문 상호”. Hours have one input per language and one hidden line that is saved (DEC-149).
    const field = (key: string) => key === 'support_hours' ? page.getByRole('textbox', { name: '문의 응대 시간 · 한국어' }) : page.locator(`main form [name="${key}"]`);
    const saveSeller = async () => {
      await page.getByRole('button', { name: '변경 내용 확인' }).click();
      await expect(page.getByRole('heading', { name: '저장하기 전에 확인해 주세요' })).toBeFocused();
      await page.getByRole('button', { name: '공개 정보 저장' }).click();
    };
    await page.goto('/studio/settings/seller');
    await expect(page.getByRole('navigation', { name: '설정 메뉴' }).getByRole('link', { name: '판매자·고객지원' })).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('[data-missing]')).toContainText('상호, 대표자, 사업자등록번호');
    await expect(page.getByText('공개', { exact: true })).toHaveCount(24); // every field is marked public
    const scope = page.locator('[data-preview-state]');
    await expect(scope).toHaveAttribute('data-preview-state', 'empty');
    await expect(scope).toContainText('공개된 판매자 정보 없음');
    await expect(page.locator('main')).toContainText('아직 저장한 적이 없습니다');
    for (const [key, value] of Object.entries(typed)) {
      await expect(field(key)).toHaveAccessibleName(new RegExp(`^${labels[key].replace(/[()]/g, '\\$&')}`));
      await field(key).fill(value);
    }
    // The preview shows the draft as customers would see it, formatted; it is not public yet.
    const preview = page.getByRole('region', { name: /고객에게 보이는 모습/ });
    await expect(preview).toContainText('000-00-00001');
    await expect(preview).toContainText('02-000-0001');
    await expect(preview).toContainText('합성상점 코코');
    await expect(preview).toContainText('형식을 확인할 항목은 미리보기에서 뺐습니다: 고객 문의 이메일');
    await expect(page.getByText(/저장하지 않은 변경 10개/)).toBeVisible();
    await expect(scope).toHaveAttribute('data-preview-state', 'draft');
    await expect(scope).toHaveText('저장 전 미리보기 · 바뀐 10개 항목은 아직 공개되지 않음');
    expect(await publicFooter()).toContain('판매자 정보 (준비중)');
    // Invalid email: refused before any database call, values kept, the field marked; nothing public changes.
    await page.getByRole('button', { name: '공개 정보 저장' }).click();
    await expect(page.locator('main').getByRole('alert')).toContainText('형식을 확인할 항목이 있습니다: 고객 문의 이메일');
    await expect(field('support_email')).toHaveAttribute('aria-invalid', 'true');
    await expect(field('representative')).toHaveValue('합성 대표자');
    expect((await mockState()).rpc.filter((call: { name: string }) => call.name === 'studio_seller_settings_save')).toHaveLength(0);
    expect(await publicFooter()).toContain('판매자 정보 (준비중)');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: info.outputPath('studio-seller-invalid-1440.png'), fullPage: true });

    // Valid save: pending, then success; inputs show the canonical values; the audit lists field names only.
    await field('support_email').fill('help@example.test');
    // A change that can be saved is shown before and after first (DEC-101); nothing is sent until it is confirmed.
    await saveSeller();
    await expect(page.getByRole('status').filter({ hasText: '공개 정보를 저장했습니다' })).toBeVisible();
    await expect(field('business_number')).toHaveValue('000-00-00001');
    await expect(field('business_name')).toHaveValue('합성상점 코코');
    await expect(page.getByText('저장된 내용과 같습니다')).toBeVisible();
    // The seller's own details are complete; who answers for personal data is still to be entered (one list with 판매 준비, DEC-188).
    await expect(page.locator('[data-missing]')).toHaveText('아직 입력하지 않은 필수 공개 항목: 개인정보 보호책임자, 개인정보 문의 이메일');
    // After the save the preview is what customers see now, not an unpublished draft.
    await expect(scope).toHaveAttribute('data-preview-state', 'public');
    await expect(scope).toHaveText('현재 공개 중인 내용 · 저장된 정보와 같습니다');
    await expect(page.locator('main')).not.toContainText('아직 공개되지 않음');
    // The last-saved time is the stored instant (read back from the database, not the browser clock), in Asia/Seoul,
    // labelled once. Expected value computed independently with Intl.
    const stored = (await mockState()).shop.seller.updated_at as string;
    const seoulText = (instant: string) => {
      const f = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(instant)).map((x) => [x.type, x.value]));
      return `${f.year}-${f.month}-${f.day} ${f.hour}:${f.minute}:${f.second} KST`;
    };
    await expect(page.locator('main')).toContainText(`마지막 저장 ${seoulText(stored)} ·`);
    await expect(page.locator('main')).not.toContainText('KST KST');
    await page.reload();
    await expect(page.locator('main')).toContainText(`마지막 저장 ${seoulText(stored)} ·`);
    await expect(scope).toHaveAttribute('data-preview-state', 'public');
    await field('support_hours').fill('합성 임시 수정');
    await expect(scope).toHaveText('저장 전 미리보기 · 바뀐 1개 항목은 아직 공개되지 않음');
    await field('support_hours').fill(typed.support_hours ?? '');
    await expect(scope).toHaveAttribute('data-preview-state', 'public');
    const afterSave = await mockState();
    const auditRow = afterSave.audit.filter((row: { kind: string }) => row.kind === 'seller_settings_updated');
    expect(auditRow).toHaveLength(1);
    expect(auditRow[0].detail.fields).toHaveLength(10);
    for (const value of ['합성상점', 'help@example.test', '000-00-00001', '02-000-0001', '테스트로']) expect(JSON.stringify(afterSave.audit)).not.toContain(value);
    // Saving touched nothing else: products, prices, notices.
    expect(afterSave.shop.shopProducts.map((p: { slug: string; status: string; price_krw: number }) => [p.slug, p.status, p.price_krw])).toEqual([['bimoji-monthly-01', 'published', 1500]]);
    expect(afterSave.shop.purchaseConsent).toBe(true);
    await page.screenshot({ path: info.outputPath('studio-seller-saved-1440.png'), fullPage: true });

    // Public without redeployment: footer on every page, the seller card beside the order form, safe links only.
    const html = await publicFooter();
    for (const text of ['상호 합성상점 코코', '대표자 합성 대표자', '사업자등록번호 000-00-00001', '통신판매업 신고번호 제0000-합성-00001호 (합성구청)', '주소 합성시 예시구 테스트로 1', '문의 시간 합성 응대 시간 문구']) {
      expect(html).toContain(text);
    }
    expect(html).toContain('href="mailto:help@example.test"');
    expect(html).toContain('href="tel:020000001"');
    expect(html).not.toContain('판매자 정보 (준비중)');
    for (const viewport of [{ width: 1440, height: 900 }, { width: 360, height: 740 }]) {
      await page.setViewportSize(viewport);
      await page.goto('/books/bimoji-monthly-01');
      const card = page.locator('[data-seller-card]');
      await expect(card).toContainText('합성상점 코코');
      await expect(card).toContainText('입금 확인합성 입금 확인 안내 문구');
      await expect(card.getByRole('link', { name: 'help@example.test' })).toHaveAttribute('href', 'mailto:help@example.test');
      await expect(page.locator('footer address')).toContainText('사업자등록번호 000-00-00001');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      await page.screenshot({ path: info.outputPath(`seller-public-${viewport.width}.png`), fullPage: true });
    }

    // An order shows the support route and the confirmation note; its own snapshots do not follow later edits.
    await page.setViewportSize({ width: 1440, height: 900 });
    const form = page.locator('form', { has: page.getByRole('heading', { name: '계좌이체로 주문' }) });
    await form.getByRole('radio', { name: '테스트은행' }).check();
    await form.getByLabel('입금자명').fill('합성 입금자');
    await form.getByRole('checkbox').check();
    await form.getByRole('button', { name: '₩1,500 주문하기' }).click();
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
    const orderUrl = page.url();
    await expect(page.locator('[data-support-card]')).toContainText('help@example.test');
    await expect(page.getByText('입금 확인 안내: 합성 입금 확인 안내 문구')).toBeVisible();
    const orderBefore = (await mockState()).shop.shopOrders[0];

    // Stale form: another save happened elsewhere; this one is refused and the typed value kept.
    await page.goto('/studio/settings/seller');
    await control({ shop: { seller: { support_email: 'other@example.test' } } });
    await field('support_hours').fill('합성 응대 시간 변경');
    await saveSeller();
    await expect(page.locator('main').getByRole('alert')).toContainText('다른 화면에서 판매자 정보가 저장되었습니다');
    await expect(field('support_hours')).toHaveValue('합성 응대 시간 변경');
    // Save failure (server error): an alert, nothing saved, the value kept.
    await page.reload();
    await control({ shop: { sellerFail: 'save' } });
    await field('support_hours').fill('');
    await saveSeller();
    await expect(page.locator('main').getByRole('alert')).toContainText('아무것도 저장되지 않았습니다');
    expect((await mockState()).shop.seller.values.support_hours).toBe('합성 응대 시간 문구');
    await control({ shop: { sellerFail: null } });
    // One text per language in the same saved line; the footer shows only the reader's own.
    await field('support_hours').fill('평일 합성');
    await page.getByRole('textbox', { name: '문의 응대 시간 · 영어' }).fill('Synthetic weekdays');
    await page.getByRole('textbox', { name: '문의 응대 시간 · 일본어' }).fill('合成の平日');
    await saveSeller();
    await expect(page.getByRole('status').filter({ hasText: '바뀐 항목: 문의 응대 시간' })).toBeVisible();
    expect((await mockState()).shop.seller.values.support_hours).toBe('평일 합성 | Synthetic weekdays | 合成の平日');
    const korean = await publicFooter();
    expect(korean).toContain('문의 시간 평일 합성');
    expect(korean).not.toContain('Synthetic weekdays');
    await expect(page.getByRole('textbox', { name: '문의 응대 시간 · 영어' })).toHaveValue('Synthetic weekdays');
    await page.getByRole('textbox', { name: '문의 응대 시간 · 영어' }).fill('');
    await page.getByRole('textbox', { name: '문의 응대 시간 · 일본어' }).fill('');
    await field('support_hours').fill('');
    // Clearing an optional field leaves it unset (not shown anywhere).
    await saveSeller();
    await expect(page.getByRole('status').filter({ hasText: '바뀐 항목: 문의 응대 시간' })).toBeVisible();
    await expect.poll(async () => (await mockState()).shop.seller.values.support_hours ?? null).toBeNull(); // the line above may still be the earlier save's
    expect(await publicFooter()).not.toContain('문의 시간');
    // The order still has its payment snapshot and consent version; only the current contact changed.
    expect((await mockState()).shop.shopOrders[0]).toEqual(orderBefore);
    await page.goto(orderUrl);
    await expect(page.locator('[data-support-card]')).toContainText('other@example.test');
    await expect(page.locator('main [data-consent-document="mock-purchase-v1"]')).toContainText('구매 안내 동의 · ');
    await expect(page.locator('main')).toContainText('000-0000-0001');

    // Studio at 360 px: one column, inputs full width, no horizontal overflow.
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/studio/settings/seller');
    const widths = await Promise.all(['business_number', 'support_phone', 'business_name'].map(async (key) => (await field(key).boundingBox())!.width));
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.screenshot({ path: info.outputPath('studio-seller-360.png'), fullPage: true });

    // Unavailable reads: the editor says so; the public site keeps working without a seller block.
    await control({ shop: { sellerFail: 'read' } });
    await page.reload();
    await expect(page.locator('main').getByRole('alert')).toContainText('판매자·고객지원 정보를 불러오지 못했습니다');
    await control({ shop: { sellerFail: 'public' } });
    const down = await request.get(`${app}/books`);
    expect(down.status()).toBe(200);
    const downHtml = await down.text();
    expect(downHtml).not.toContain('판매자 정보 (준비중)');
    expect(downHtml).not.toContain('help@example.test');
    // A revoked grant cannot open the editor (403) and cannot save.
    await control({ shop: { sellerFail: null }, grant: { revoked: true } });
    expect((await page.goto('/studio/settings/seller'))!.status()).toBe(403);
    await context.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('NOTICE-01: Studio 구매·다운로드 안내 — operator-only drafts with the customer preview; activation is separate (note + review check); accepted versions and order records unchanged; 360 px (local mock)', async ({ browser, request }, info) => {
  test.setTimeout(180_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  const calls = async (name: string) => (await mockState()).rpc.filter((call: { name: string }) => call.name === name).length;
  // TEST ONLY synthetic notice text (not legal text). Includes markup-like text, which must render as text.
  const TITLE = '합성 구매 안내 제목';
  const BODY = 'TEST ONLY 합성 구매 안내 첫 줄\n- <b>굵게</b> 는 글자 그대로\n- 셋째 줄';
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  try {
    const out = await request.get(`${app}/studio/settings/notices`, { maxRedirects: 0 });
    expect([out.status(), out.headers().location]).toEqual([307, '/login?next=%2Fstudio%2Fsettings%2Fnotices']);

    const { context, page } = await operatorPage(browser, app, '/studio/settings/notices');
    await page.setViewportSize({ width: 1440, height: 900 });
    // The signed-in product page (the order form and its notice are shown only to signed-in customers).
    const productPage = async () => { const tab = await context.newPage(); await tab.goto('/books/bimoji-monthly-01'); const html = await tab.content(); await tab.close(); return html; };
    // An order accepted under the current version (mock-purchase-v1) before anything changes.
    await page.goto('/books/bimoji-monthly-01');
    const form = page.locator('form', { has: page.getByRole('heading', { name: '계좌이체로 주문' }) });
    await expect(form).toContainText('TEST ONLY purchase notice');
    await form.getByRole('radio', { name: '테스트은행' }).check();
    await form.getByLabel('입금자명').fill('합성 입금자');
    await form.getByRole('checkbox').check();
    await form.getByRole('button', { name: '₩1,500 주문하기' }).click();
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
    const orderUrl = page.url();
    const before = await mockState();
    const orderBefore = before.shop.shopOrders[0];
    const productsBefore = JSON.stringify(before.shop.shopProducts);
    const accountsBefore = JSON.stringify(before.shop.accounts);

    await page.goto('/studio/settings/notices');
    await expect(page.getByRole('navigation', { name: '설정 메뉴' }).getByRole('link', { name: '구매·다운로드 안내' })).toHaveAttribute('aria-current', 'page');
    const purchase = page.locator('[data-notice-kind="purchase"]');
    await expect(purchase.locator('[data-active-summary]')).toContainText('활성 버전 mock-purchase-v1');
    await expect(purchase.locator('[data-active-summary]')).toContainText('동의 기록 1건');
    await expect(page.locator('[data-notice-kind="download"] [data-active-summary]')).toContainText('활성 버전 mock-download-v1');

    // New draft: validation before any database call; the preview is the customer markup, text only.
    await purchase.getByRole('button', { name: '새 초안', exact: true }).click();
    const editor = purchase.locator('[data-notice-editor="new"]');
    await editor.getByLabel('버전 ID', { exact: true }).fill('Bad ID');
    await editor.getByLabel('제목', { exact: true }).fill(TITLE);
    await editor.getByLabel('본문', { exact: true }).fill(BODY);
    const preview = purchase.locator('[data-notice-preview]');
    await expect(preview.locator('h4')).toHaveText(TITLE);
    await expect(preview).toContainText('<b>굵게</b> 는 글자 그대로');
    expect(await preview.locator('b').count()).toBe(0);
    await expect(purchase.locator('[data-notice-scope]')).toHaveText('초안 미리보기 · 저장 전 · 고객에게 보이지 않음');
    await editor.getByRole('button', { name: '초안 저장' }).click();
    await expect(editor.getByText('버전 ID는 영문 소문자')).toBeVisible();
    expect(await calls('studio_consent_draft_save')).toBe(0);
    await editor.getByLabel('버전 ID', { exact: true }).fill('syn-purchase-2027-01');
    await expect(editor.getByText('버전 ID는 영문 소문자')).toHaveCount(0); // the error clears once corrected
    await expect(editor.getByRole('alert')).toHaveCount(0);
    // Customer text names no version id; a draft has no effective date yet. The id stays in the markup.
    await expect(preview.locator('[data-notice-version="syn-purchase-2027-01"]')).toHaveText('활성화한 날부터 적용');
    await expect(preview).toContainText('위 구매 안내를 확인하고 주문합니다.');
    await expect(preview).not.toContainText('syn-purchase-2027-01');
    await page.screenshot({ path: info.outputPath('studio-notices-draft-1440.png'), fullPage: true });
    await editor.getByRole('button', { name: '초안 저장' }).click();
    await expect(page.getByRole('status').filter({ hasText: '초안 syn-purchase-2027-01을(를) 저장했습니다' })).toBeVisible();
    await expect(purchase.locator('[data-notice-row="syn-purchase-2027-01"]')).toContainText('초안');
    // A saved draft is not public: customers still see and accept the active version.
    let html = await productPage();
    expect(html).not.toContain(TITLE);
    expect(html).toContain('mock-purchase-v1');

    // Unsaved edits block activation; the saved text (by its hash) is what gets activated.
    const draftEditor = purchase.locator('[data-notice-editor="syn-purchase-2027-01"]');
    const panel = purchase.locator('[data-activate="syn-purchase-2027-01"]');
    await expect(panel).toContainText('현재 활성 버전mock-purchase-v1 → 보관됨 (동의 기록 1건은 그대로)');
    await expect(panel).toContainText('공개된 상품 1개의 주문 양식이 이 안내로 열립니다');
    await draftEditor.getByLabel('본문', { exact: true }).fill(`${BODY}\n- 넷째 줄`);
    await expect(panel.locator('[data-activate-blocked]')).toBeVisible();
    await draftEditor.getByRole('button', { name: '초안 저장' }).click();
    await expect(panel.locator('[data-activate-blocked]')).toHaveCount(0); // saved: the page now holds the new text and hash
    await expect(page.getByRole('status').filter({ hasText: '초안 syn-purchase-2027-01을(를) 저장했습니다' })).toBeVisible();
    const draftDoc = (await mockState()).shop.notices.find((d: { id: string }) => d.id === 'syn-purchase-2027-01');
    expect(draftDoc.body).toBe(`${BODY}\n- 넷째 줄`);
    await expect(panel).toContainText(draftDoc.body_sha256);

    // Activation needs the review check and a note; refused locally first, nothing changes.
    await panel.getByRole('button', { name: '이 버전 활성화' }).click();
    await expect(panel.getByRole('alert')).toContainText('확인란을 선택해 주세요');
    await panel.getByRole('checkbox').check();
    await panel.getByRole('button', { name: '이 버전 활성화' }).click();
    await expect(panel.getByRole('alert')).toContainText('승인 기록을 적어 주세요');
    expect(await calls('studio_consent_activate')).toBe(0);
    // A server failure says nothing changed.
    await control({ shop: { noticeFail: 'activate' } });
    await panel.getByLabel(/승인 기록/).fill('TEST ONLY 합성 승인 기록');
    await panel.getByRole('checkbox').check();
    await panel.getByRole('button', { name: '이 버전 활성화' }).click();
    await expect(panel.getByRole('alert')).toContainText('아무것도 바뀌지 않았습니다');
    expect(activeId(await mockState())).toBe('mock-purchase-v1');
    await control({ shop: { noticeFail: null } });
    await panel.getByRole('checkbox').check();
    await panel.getByRole('button', { name: '이 버전 활성화' }).click();
    await expect(page.getByRole('status').filter({ hasText: '버전 syn-purchase-2027-01을(를) 활성화했습니다 (이전 버전 mock-purchase-v1은(는) 보관됨)' })).toBeVisible();
    await expect(purchase.locator('[data-active-summary]')).toContainText('활성 버전 syn-purchase-2027-01');
    await expect(purchase.locator('[data-notice-row="mock-purchase-v1"]')).toContainText('보관');
    await expect(purchase.locator('[data-notice-view="syn-purchase-2027-01"]')).toContainText('이 버전의 문구는 고칠 수 없습니다');

    // Audit: ids, kinds and hashes only.
    const after = await mockState();
    const audits = after.audit.filter((row: { kind: string }) => row.kind.startsWith('consent_'));
    expect(audits.map((row: { kind: string }) => row.kind)).toEqual(['consent_draft_saved', 'consent_draft_saved', 'consent_activated']);
    expect(JSON.stringify(audits)).not.toContain('TEST ONLY');
    // Activation published nothing and changed no price, account or existing order.
    expect(JSON.stringify(after.shop.shopProducts)).toBe(productsBefore);
    expect(JSON.stringify(after.shop.accounts)).toBe(accountsBefore);
    expect(after.shop.shopOrders[0]).toEqual(orderBefore);

    // Customers now see the new version, as text; the earlier order keeps its accepted version and can re-read it.
    html = await productPage();
    expect(html).toContain(TITLE);
    expect(html).toContain('&lt;b&gt;굵게&lt;/b&gt;');
    expect(html).toContain('위 구매 안내를 확인하고 주문합니다.');
    expect(html).toContain('name="consentDocument" value="syn-purchase-2027-01"');
    await page.goto(orderUrl);
    await expect(page.locator('main [data-consent-document="mock-purchase-v1"]')).toContainText('구매 안내 동의 · ');
    await expect(page.locator('main')).not.toContainText('mock-purchase-v1');
    const accepted = page.locator('[data-accepted-notice]');
    await expect(accepted.locator('summary')).toHaveText('주문할 때 확인한 구매 안내 보기 (2026년 1월 1일부터 적용)');
    await accepted.locator('summary').click();
    await expect(accepted.locator('[data-notice-version="mock-purchase-v1"]')).toHaveText('2026년 1월 1일부터 적용');
    await expect(accepted).toContainText('Synthetic purchase notice for tests; not legal text.');
    await expect(accepted).not.toContainText(TITLE);

    // A retired version is read-only; its text can seed a new draft, and drafts can be deleted.
    await page.goto('/studio/settings/notices');
    await purchase.locator('[data-notice-row="mock-purchase-v1"]').getByRole('button', { name: '보기' }).click();
    await expect(purchase.locator('[data-notice-view="mock-purchase-v1"]')).toContainText('보관 (더 이상 표시·동의되지 않음)');
    await purchase.getByRole('button', { name: '이 문구로 새 초안 만들기' }).click();
    await expect(purchase.locator('[data-notice-editor="new"]').getByLabel('본문', { exact: true })).toHaveValue('Synthetic purchase notice for tests; not legal text.');
    await purchase.locator('[data-notice-editor="new"]').getByLabel('버전 ID', { exact: true }).fill('syn-purchase-copy');
    await purchase.locator('[data-notice-editor="new"]').getByRole('button', { name: '초안 저장' }).click();
    await expect(page.getByRole('status').filter({ hasText: '초안 syn-purchase-copy' })).toBeVisible();
    // Stale replace: the draft changed elsewhere (TEST ONLY: hash altered in the mock), so nothing is saved.
    const copy = purchase.locator('[data-notice-editor="syn-purchase-copy"]');
    await control({ shop: { noticeStale: 'syn-purchase-copy' } });
    await copy.getByLabel('제목', { exact: true }).fill('합성 다른 제목');
    await copy.getByRole('button', { name: '초안 저장' }).click();
    await expect(copy.getByRole('alert')).toContainText('그 사이 이 안내가 바뀌었습니다');
    await page.reload();
    await purchase.locator('[data-notice-row="syn-purchase-copy"]').getByRole('button', { name: '편집·활성화' }).click();
    await copy.getByRole('button', { name: '초안 삭제' }).click();
    await expect(page.getByRole('status').filter({ hasText: '초안 syn-purchase-copy을(를) 삭제했습니다' })).toBeVisible();
    await expect(purchase.locator('[data-notice-row="syn-purchase-copy"]')).toHaveCount(0);

    // 360 px: editor and preview stack in one column without horizontal overflow.
    await page.setViewportSize({ width: 360, height: 740 });
    await purchase.getByRole('button', { name: '새 초안', exact: true }).click();
    await purchase.locator('[data-notice-editor="new"]').getByLabel('본문', { exact: true }).fill(BODY);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.screenshot({ path: info.outputPath('studio-notices-360.png'), fullPage: true });

    // Read failure is reported; a revoked grant cannot open the page.
    await control({ shop: { noticeFail: 'read' } });
    await page.reload();
    await expect(page.locator('main').getByRole('alert')).toContainText('안내 버전을 불러오지 못했습니다');
    await control({ shop: { noticeFail: null }, grant: { revoked: true } });
    expect((await page.goto('/studio/settings/notices'))!.status()).toBe(403);
    await context.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});
const activeId = (state: { shop: { notices: { kind: string; status: string; id: string }[]; builtinPurchaseRetired: unknown } }) =>
  state.shop.notices.find((d) => d.kind === 'purchase' && d.status === 'active')?.id ?? (state.shop.builtinPurchaseRetired ? null : 'mock-purchase-v1');

test('NOTICE-03: Studio 구매·다운로드 안내 — text, selection and composition stay while the server answers late, refuses or never answers; more typing during a save is kept; a retry makes no second draft (local mock)', async ({ browser, browserName }) => {
  test.setTimeout(120_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  const stored = async (id: string) => (await mockState()).shop.notices.filter((d: { id: string }) => d.id === id);
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  try {
    const { context, page } = await operatorPage(browser, app, '/studio/settings/notices');
    page.setDefaultTimeout(10_000);
    const crashes: string[] = [];
    page.on('pageerror', (error) => crashes.push(String(error)));
    const purchase = page.locator('[data-notice-kind="purchase"]');
    const editor = purchase.locator('[data-notice-editor]');
    const id = editor.getByLabel('버전 ID', { exact: true }), title = editor.locator('input[name="title"]'), body = editor.locator('textarea[name="body"]');
    const save = editor.getByRole('button', { name: /초안 저장|저장 중/ });
    const range = (field: typeof id) => field.evaluate((e) => [(e as HTMLInputElement).selectionStart, (e as HTMLInputElement).selectionEnd]);
    const values = async () => [await id.inputValue(), await title.inputValue(), await body.inputValue()];
    // How the server answers the next saving: late, not at all although it was done, or not reached.
    let how: 'late' | 'lost' | 'unreached' = 'late', gate: { open: () => void; wait: Promise<void> }, answers = 0;
    const shut = () => { let open = () => {}; const wait = new Promise<void>((done) => { open = done; }); gate = { open, wait }; };
    await page.route('**/studio/settings/notices', async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      const answer = how === 'unreached' ? null : await route.fetch();
      await gate.wait;
      if (how === 'late') await route.fulfill({ response: answer! }); else await route.abort('connectionreset');
      answers += 1;
    });
    const send = async (next: typeof how) => { how = next; shut(); answers = 0; await save.click(); await expect(save).toHaveAttribute('aria-busy', 'true'); };
    const arrive = async () => { gate.open(); await expect.poll(() => answers).toBe(1); await expect(save).not.toHaveAttribute('aria-busy', 'true'); };
    const fresh = async () => { await page.goto('/studio/settings/notices'); await purchase.getByRole('button', { name: '새 초안', exact: true }).click(); await page.evaluate(() => { (window as unknown as { resets: number }).resets = 0; document.addEventListener('reset', () => { (window as unknown as { resets: number }).resets += 1; }, true); }); };
    const resets = () => page.evaluate(() => (window as unknown as { resets: number }).resets);

    // Refused, late. Everything selected before the answer and replaced after it, in three scripts.
    await fresh();
    await id.fill('Bad ID'); await title.fill('제목'); await body.fill('본문');
    for (const [field, text] of [[title, '새 제목 한글'], [title, '新しい題名かな'], [title, 'New title'], [body, '한국어 本文 text\n둘째 줄'], [id, 'syn-typing-1']] as const) {
      if (await id.inputValue() !== 'Bad ID') await id.fill('Bad ID');
      await send('late');
      await field.click(); await field.selectText();
      const before = await range(field);
      await arrive();
      expect(await range(field)).toEqual(before);
      await expect(field).toBeFocused();
      await page.keyboard.insertText(text);
      await expect(field).toHaveValue(text);
    }
    // A caret in the middle and a part that is selected stay where they are as well.
    await id.fill('Bad ID'); await title.fill('abcdef');
    for (const [from, to] of [[3, 3], [1, 4]]) {
      await send('late'); await title.focus(); await title.evaluate((e, [a, b]) => (e as HTMLInputElement).setSelectionRange(a, b), [from, to]);
      await arrive(); expect(await range(title)).toEqual([from, to]);
    }
    await page.keyboard.insertText('X'); await expect(title).toHaveValue('aXef');
    // Typed letter by letter across the answer, several corrections in a row.
    await send('late'); await title.click(); await title.selectText();
    for (const letter of '연속') await page.keyboard.insertText(letter);
    await arrive(); for (const letter of ' 수정 1') await page.keyboard.insertText(letter);
    await expect(title).toHaveValue('연속 수정 1');
    // Pasted over everything: a paste event, then the text as the browser puts it in.
    await send('late'); await body.click(); await body.selectText(); await arrive();
    await body.evaluate((e) => { e.dispatchEvent(new Event('paste', { bubbles: true })); document.execCommand('insertText', false, '붙여 넣은 글 貼り付け pasted'); });
    await expect(body).toHaveValue('붙여 넣은 글 貼り付け pasted');
    // A composition that is still open when the answer comes. Only Chromium lets a test drive a real one.
    if (browserName === 'chromium') {
      const keys = await context.newCDPSession(page);
      for (const [steps, done] of [[['ㅎ', '하', '한'], '한'], [['k', 'か', 'かな'], '仮名']] as const) {
        await send('late'); await title.click(); await title.selectText();
        for (const text of steps) await keys.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
        await arrive(); await expect(title).toHaveValue(steps.at(-1)!);
        await keys.send('Input.insertText', { text: done }); await expect(title).toHaveValue(done);
      }
    }
    expect(await resets()).toBe(0); // the cause: no answer may empty the form, in any browser
    expect(await stored('syn-typing-1')).toHaveLength(0);

    // Never reached: nothing is claimed, the page and its text stay, and trying again saves it once.
    await id.fill('syn-typing-1'); await title.fill('첫 제목'); await body.fill('첫 본문');
    await send('unreached'); await arrive();
    await expect(editor.getByRole('alert')).toContainText('처리됐는지 알 수 없습니다');
    expect(await values()).toEqual(['syn-typing-1', '첫 제목', '첫 본문']);
    // A new draft is saved while the operator goes on: the same fields stay, with what was typed last.
    await send('late'); await body.click(); await body.press('End'); await page.keyboard.insertText(' 그리고 더 쓴 글'); await arrive();
    await expect(purchase.locator('[data-notice-row="syn-typing-1"]')).toBeVisible();
    await expect(body).toBeFocused(); await page.keyboard.insertText('!');
    expect(await values()).toEqual(['syn-typing-1', '첫 제목', '첫 본문 그리고 더 쓴 글!']);
    await expect(editor).toContainText('저장하지 않은 변경이 있습니다');
    await expect(purchase.locator('[data-activate-blocked]')).toBeVisible();
    expect((await stored('syn-typing-1')).map((d: { body: string }) => d.body)).toEqual(['첫 본문']);
    await send('late'); await arrive(); await expect(editor).toContainText('저장된 초안과 같습니다');
    expect((await stored('syn-typing-1')).map((d: { body: string }) => d.body)).toEqual(['첫 본문 그리고 더 쓴 글!']);

    // Saved, but the answer got lost: a new draft and one that was there. One more try shows it, the next one saves the newest text.
    await fresh(); await id.fill('syn-typing-2'); await title.fill('둘째'); await body.fill('하나');
    for (const text of ['하나', '둘']) {
      await body.fill(text); await send('lost'); await arrive(); await expect(editor.getByRole('alert')).toContainText('처리됐는지 알 수 없습니다');
      await body.fill(`${text} 고침`); await send('late'); await arrive(); await expect(editor.getByRole('alert')).toContainText('서버의 초안이 바뀌어 있었습니다');
      expect(await values()).toEqual(['syn-typing-2', '둘째', `${text} 고침`]);
      await send('late'); await arrive(); await expect(editor.getByRole('alert')).toHaveCount(0);
      expect((await stored('syn-typing-2')).map((d: { body: string }) => d.body)).toEqual([`${text} 고침`]);
    }
    // Somebody else's change is still not written over: after an ordinary conflict the same text is refused again.
    const other = await context.newPage(); await other.goto('/studio/settings/notices');
    await other.locator('[data-notice-row="syn-typing-2"]').getByRole('button', { name: '편집·활성화' }).click();
    await other.locator('[data-notice-editor="syn-typing-2"] textarea[name="body"]').fill('다른 화면에서 고침'); await other.locator('[data-notice-editor="syn-typing-2"]').getByRole('button', { name: '초안 저장' }).click();
    await expect.poll(async () => (await stored('syn-typing-2'))[0].body).toBe('다른 화면에서 고침'); await other.close();
    await body.fill('이 화면의 글');
    for (let n = 0; n < 2; n += 1) { await send('late'); await arrive(); await expect(editor.getByRole('alert')).toContainText('그 사이 이 안내가 바뀌었습니다'); }
    await expect(body).toHaveValue('이 화면의 글'); expect((await stored('syn-typing-2'))[0].body).toBe('다른 화면에서 고침');

    // The approval note of an activation that is refused.
    const panel = purchase.locator('[data-activate="syn-typing-1"]');
    await page.goto('/studio/settings/notices'); await purchase.locator('[data-notice-row="syn-typing-1"]').getByRole('button', { name: '편집·활성화' }).click();
    const note = panel.locator('textarea[name="note"]'), activate = panel.getByRole('button', { name: /이 버전 활성화|활성화 중/ });
    await note.fill('검토함'); how = 'late'; shut(); answers = 0; await activate.click(); await note.click(); await note.selectText(); gate!.open(); await expect.poll(() => answers).toBe(1);
    await expect(panel.getByRole('alert')).toBeVisible(); expect(await range(note)).toEqual([0, 3]);
    await page.keyboard.insertText('다시 적음'); await expect(note).toHaveValue('다시 적음');
    expect((await stored('syn-typing-1'))[0].status).toBe('draft');
    expect(crashes).toEqual([]);
    await context.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('EXPIRY-01: 24-hour payment deadline shown in KST; scheduled cancellation without visits; held notices, notice at the deadline, confirmation after it, no-deposit cancel, deposits after cancellation (refund and reopen); 360 px (local mock)', async ({ browser }, info) => {
  test.setTimeout(180_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  type ShopOrder = { id: string; order_number: string; status: string; cancel_reason: string | null; payment_due_at: string; created_at: string };
  const shopOrder = async (id: string) => ((await mockState()).shop.shopOrders as ShopOrder[]).find((o) => o.id === id)!;
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], storage: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  try {
    const { context, page } = await operatorPage(browser, app, '/books/bimoji-monthly-01');
    const place = async () => {
      await page.goto('/books/bimoji-monthly-01');
      const form = page.locator('form', { has: page.getByRole('heading', { name: '계좌이체로 주문' }) });
      await expect(form.locator('[data-deadline-rule]')).toContainText('주문 후 24시간 안에 입금해 주세요');
      await form.getByRole('radio', { name: '테스트은행' }).check();
      await form.getByLabel('입금자명').fill('합성 입금자');
      await form.getByRole('checkbox').check();
      await form.getByRole('button', { name: '₩1,500 주문하기' }).click();
      await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
      return page.url().split('/').at(-1)!;
    };
    const kst = (iso: string) => new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short',
      hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Seoul' }).format(new Date(iso));

    // A. The deadline: stored created_at + 24 h, shown once in Asia/Seoul on the order, the instructions and the library.
    const a = await place();
    const stored = await shopOrder(a);
    expect(Date.parse(stored.payment_due_at) - Date.parse(stored.created_at)).toBe(24 * 3600 * 1000);
    await expect(page.locator('[data-deadline="open"]')).toContainText(`입금 기한 ${kst(stored.payment_due_at)} KST`);
    await expect(page.locator('[data-deadline="open"]')).toContainText(/23시간 5\d분 남음/);
    await expect(page.getByRole('region', { name: '입금 안내' })).toContainText(kst(stored.payment_due_at));
    await page.setViewportSize({ width: 360, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
    await page.screenshot({ path: info.outputPath('order-deadline-360.png'), fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/library');
    await expect(page.locator('[data-library-deadline="open"]')).toContainText(`${kst(stored.payment_due_at)} KST까지 입금해 주세요`);

    // A notice before the deadline holds the order: the scheduler skips it after the deadline.
    await page.goto(`/orders/${a}`);
    await page.getByRole('button', { name: '입금했습니다' }).click();
    await expect(page.locator('[data-deadline="reported"]')).toContainText('자동으로 취소되지 않고');
    await expect(page.locator('[data-deadline="reported"]')).toContainText('알림은 입금 확인이 아니며');
    await control({ shop: { orderDue: { order: a, offsetMs: -3_600_000 } } });
    await control({ shop: { runExpiry: true } });
    expect((await shopOrder(a)).status).toBe('awaiting_payment');
    await page.goto('/studio/orders?status=awaiting_payment&open=1');
    const panel = page.getByRole('region', { name: /입금 기한 · 자동 취소/ });
    await expect(panel).toHaveAttribute('data-expiry-status', 'running');
    await expect(panel).toContainText('기한이 지난 입금 알림 주문 1건');
    const rowA = page.getByRole('row').filter({ hasText: stored.order_number });
    await expect(rowA.locator('[data-deadline="held"]')).toContainText('통장 확인 필요');
    // The operator found no deposit: cancelled with a reference; the customer sees why.
    await page.goto(`/studio/orders/${a}`);
    const noDeposit = page.getByRole('region', { name: '입금 없음 처리' });
    await expect(noDeposit).toContainText('자동으로 취소되지 않습니다');
    // The required checkbox blocks an unchecked submit in the browser (the action re-checks it: CN_CHECK_REQUIRED).
    await expect(noDeposit.getByRole('checkbox')).toHaveAttribute('required', '');
    await noDeposit.getByLabel('확인 메모').fill('TEST statement checked');
    await noDeposit.getByRole('checkbox').check();
    await noDeposit.getByRole('button', { name: '입금 없음 · 주문 취소' }).click();
    await expect(page.getByRole('status').filter({ hasText: '입금이 없음을 기록하고' })).toBeVisible();
    expect((await shopOrder(a)).cancel_reason).toBe('no_deposit');
    // Then a deposit turns up for it after all: recorded as owed back, then the refund transfer.
    const late = page.getByRole('region', { name: '취소 후 입금' });
    await late.getByLabel('입금 확인 참조').fill('TEST-late-a');
    await late.getByLabel('통장에 실제로 들어온 금액(원)').fill('2,000');
    await late.getByRole('radio', { name: /입금액 돌려드리기/ }).check();
    await late.getByRole('checkbox').check();
    await late.getByRole('button', { name: '취소 후 입금 기록' }).click();
    await expect(page.getByRole('status').filter({ hasText: '환불할 금액으로 기록했습니다' })).toBeVisible();
    await expect(late.locator('[data-late-deposit="late_deposit_refund_due"]')).toContainText('₩2,000');
    await page.screenshot({ path: info.outputPath('studio-late-deposit-1440.png'), fullPage: true });
    await page.goto('/studio/orders');
    await expect(page.locator('[data-refunds-due="1"]')).toContainText(stored.order_number);
    await page.goto(`/studio/orders/${a}`);
    await late.getByLabel('환불 이체 참조').fill('TEST-refund-a');
    await late.getByRole('checkbox').check();
    await late.getByRole('button', { name: '환불 완료 기록' }).click();
    await expect(page.getByRole('status').filter({ hasText: '환불 이체 완료를 기록했습니다' })).toBeVisible();
    await expect(page.getByRole('region', { name: '입금 처리 기록' })).toContainText('환불 완료');
    await page.goto(`/orders/${a}`);
    await expect(page.locator('[data-cancelled="no_deposit"]')).toContainText('입금이 확인되지 않아 취소된 주문');
    await expect(page.getByRole('button', { name: '입금했습니다' })).toHaveCount(0);

    // B. A notice pressed at the deadline (page loaded before it): refused, and the order is cancelled in that call.
    const b = await place();
    await expect(page.locator('[data-deadline="open"]')).toBeVisible();
    await control({ shop: { orderDue: { order: b, offsetMs: -1 } } });
    await page.getByRole('button', { name: '입금했습니다' }).click();
    await expect(page.locator('main').getByRole('alert').first()).toContainText('입금 기한이 지나 주문이 자동으로 취소되었습니다');
    await expect(page.locator('[data-cancelled="payment_expired"]')).toBeVisible();
    expect(((await mockState()).shop.notifications as Record<string, unknown>)[b]).toBeUndefined();

    // D. Past the deadline but not yet swept: the customer is told not to pay; an operator confirmation records the expiry instead.
    const d = await place();
    await control({ shop: { orderDue: { order: d, offsetMs: -1000 } } });
    await page.reload();
    await expect(page.locator('[data-deadline="expiring"]')).toContainText('이 주문으로는 입금하지 마세요');
    await expect(page.getByRole('region', { name: '입금 안내' })).toHaveCount(0);
    await page.goto(`/studio/orders/${d}`);
    const confirm = page.getByRole('region', { name: '입금 확인' });
    await expect(confirm).toContainText('확인 대신 취소가 기록됩니다');
    await confirm.getByLabel('입금 확인 참조').fill('TEST-late-confirm');
    await confirm.getByLabel('통장에 실제로 들어온 금액(원)').fill('1,500');
    await confirm.getByRole('checkbox').check();
    await confirm.getByRole('button', { name: '입금 확인' }).click();
    await expect(page.locator('main').getByRole('alert')).toContainText('확인 대신 자동 취소되었습니다');
    expect((await shopOrder(d)).cancel_reason).toBe('payment_expired');

    // C. Nobody visits: the scheduler alone cancels it (no session, audit without an actor). A real deposit then reopens it.
    const c = await place();
    await control({ shop: { orderDue: { order: c, offsetMs: -1 } } });
    await control({ shop: { runExpiry: true } });
    await control({ shop: { runExpiry: true } });
    const state = await mockState();
    expect(state.shop.shopOrders.find((o: ShopOrder) => o.id === c).cancel_reason).toBe('payment_expired');
    expect(state.audit.filter((row: { kind: string; actor: string | null; detail: { order?: string } }) => row.kind === 'order_expired' && row.detail.order === c)
      .map((row: { actor: string | null }) => row.actor)).toEqual([null]);
    await page.goto(`/orders/${c}`);
    await expect(page.locator('[data-cancelled="payment_expired"]')).toContainText('24시간 안에 입금이 확인되지 않아 자동으로 취소');
    await expect(page.getByRole('heading', { name: '파일 받기' })).toHaveCount(0);
    await page.goto(`/studio/orders/${c}`);
    await late.getByLabel('입금 확인 참조').fill('TEST-late-c');
    await late.getByLabel('통장에 실제로 들어온 금액(원)').fill('1,500');
    await late.getByRole('radio', { name: /주문 다시 열기/ }).check();
    await late.getByRole('checkbox').check();
    await late.getByRole('button', { name: '취소 후 입금 기록' }).click();
    await expect(page.getByRole('status').filter({ hasText: '주문을 다시 열었습니다' })).toBeVisible();
    await page.goto(`/orders/${c}`);
    await expect(page.getByRole('heading', { name: '파일 받기' })).toBeVisible();
    await expect(page.locator('[data-refund-state="open"]')).toContainText('단순 변심으로도 환불을 요청할 수 있습니다');
    await expect(page.getByLabel('사유').locator('option[value="change"]')).toHaveCount(1);
    await page.goto('/studio/audit');
    await expect(page.locator('main')).toContainText('입금 기한 만료로 자동 취소');
    await context.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('NOTICE-02: ready-made notices — loaded into the editor only (no save or activation), unsaved edits protected, unique ids; the activated template looks the same in the Studio preview and at checkout; 360 px (local mock)', async ({ browser }, info) => {
  test.setTimeout(180_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  const calls = async (name: string) => (await mockState()).rpc.filter((call: { name: string }) => call.name === name).length;
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const [purchaseId, downloadId] = [`purchase-${day}`, `download-${day}`];
  const { purchase: P, download: D } = noticeTemplates;
  // No notice versions at all: ordering stays closed and no template text reaches customers.
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: false, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two', purchaseConsent: false } });
  try {
    const { context, page } = await operatorPage(browser, app, '/studio/settings/notices');
    const productHtml = async () => { const tab = await context.newPage(); await tab.goto('/books/bimoji-monthly-01'); const html = await tab.content(); await tab.close(); return html; };
    let html = await productHtml();
    expect(html).toContain('구매 안내가 확정되지 않아 아직 주문을 받지 않습니다');
    expect(html).not.toContain(P.title);

    await page.goto('/studio/settings/notices');
    const purchase = page.locator('[data-notice-kind="purchase"]');
    const download = page.locator('[data-notice-kind="download"]');
    // Empty sections: the template is the primary action, writing from scratch the secondary one.
    for (const section of [purchase, download]) {
      const start = section.locator('[data-notice-start]');
      await expect(start.getByRole('button')).toHaveText(['기본 안내문 불러오기', '직접 작성']);
    }
    await page.screenshot({ path: info.outputPath('notices-empty-1440.png'), fullPage: true });

    // Load: id suggested (Seoul date), title and full body in the editor; nothing saved or activated.
    await purchase.getByRole('button', { name: '기본 안내문 불러오기' }).click();
    const editor = purchase.locator('[data-notice-editor="new"]');
    await expect(editor.getByLabel('버전 ID', { exact: true })).toHaveValue(purchaseId);
    await expect(editor.getByLabel('제목', { exact: true })).toHaveValue(P.title);
    await expect(editor.getByLabel('본문', { exact: true })).toHaveValue(P.body);
    await expect(editor.locator('[data-template-loaded]')).toContainText('아직 저장되지 않았고 고객에게 보이지 않습니다');
    const preview = purchase.locator('[data-notice-preview]');
    await expect(preview.locator('h4')).toHaveText(P.title);
    await expect(preview.locator('h5')).toHaveText(['상품', '이용 범위', '결제와 입금 기한', '취소와 환불', '문의']);
    await expect(preview.locator(`[data-notice-version="${purchaseId}"]`)).toHaveText('활성화한 날부터 적용');
    expect(await calls('studio_consent_draft_save')).toBe(0);
    expect(await calls('studio_consent_activate')).toBe(0);
    await page.screenshot({ path: info.outputPath('notices-template-1440.png'), fullPage: true });

    // Unsaved edits are not replaced without confirmation; cancel keeps them, confirm replaces them.
    const bodyField = editor.getByLabel('본문', { exact: true });
    await bodyField.fill(`${P.body}\n- TEST ONLY 운영자가 고친 줄`);
    await editor.getByRole('button', { name: '기본 안내문 불러오기' }).click();
    const confirm = editor.locator('[data-template-confirm]');
    await expect(confirm).toContainText('저장하지 않은 변경은 사라집니다');
    await confirm.getByRole('button', { name: '취소' }).click();
    await expect(confirm).toHaveCount(0);
    await expect(bodyField).toHaveValue(`${P.body}\n- TEST ONLY 운영자가 고친 줄`);
    await editor.getByRole('button', { name: '기본 안내문 불러오기' }).click();
    await confirm.getByRole('button', { name: '기본 안내문으로 바꾸기' }).click();
    await expect(bodyField).toHaveValue(P.body);
    await expect(editor.getByLabel('버전 ID', { exact: true })).toHaveValue(purchaseId); // an id already there is kept

    // Saving is the operator's explicit step; it creates a draft only.
    await editor.getByRole('button', { name: '초안 저장' }).click();
    await expect(page.getByRole('status').filter({ hasText: `초안 ${purchaseId}을(를) 저장했습니다` })).toBeVisible();
    const saved = (await mockState()).shop.notices.find((d: { id: string }) => d.id === purchaseId);
    expect([saved.status, saved.title, saved.body]).toEqual(['draft', P.title, P.body]);
    expect(await calls('studio_consent_activate')).toBe(0);
    expect(await productHtml()).not.toContain(P.title);

    // A saved draft with no unsaved edits loads without a question; a second template draft gets the next id.
    const draftEditor = purchase.locator(`[data-notice-editor="${purchaseId}"]`);
    await draftEditor.getByRole('button', { name: '기본 안내문 불러오기' }).click();
    await expect(draftEditor.locator('[data-template-confirm]')).toHaveCount(0);
    await draftEditor.getByRole('button', { name: '닫기' }).click();
    await purchase.getByRole('button', { name: '기본 안내문으로 새 초안' }).click();
    await expect(purchase.locator('[data-notice-editor="new"]').getByLabel('버전 ID', { exact: true })).toHaveValue(`${purchaseId}-2`);
    await purchase.locator('[data-notice-editor="new"]').getByRole('button', { name: '닫기' }).click();
    // While a draft editor is open, no start button can replace it.
    await purchase.locator(`[data-notice-row="${purchaseId}"]`).getByRole('button', { name: '편집·활성화' }).click();
    await expect(purchase.locator('[data-notice-start]')).toHaveCount(0);

    // Writing from scratch, then loading: typed text is protected; the id is suggested only when empty.
    await download.getByRole('button', { name: '직접 작성' }).click();
    const own = download.locator('[data-notice-editor="new"]');
    await expect(own.getByLabel('버전 ID', { exact: true })).toHaveValue('');
    await expect(own.getByLabel('본문', { exact: true })).toHaveValue('');
    await own.getByLabel('제목', { exact: true }).fill('TEST ONLY 직접 쓴 제목');
    await own.getByRole('button', { name: '기본 안내문 불러오기' }).click();
    await own.locator('[data-template-confirm]').getByRole('button', { name: '기본 안내문으로 바꾸기' }).click();
    await expect(own.getByLabel('버전 ID', { exact: true })).toHaveValue(downloadId);
    await expect(own.getByLabel('본문', { exact: true })).toHaveValue(D.body);
    await expect(download.locator('[data-notice-preview] h5')).toHaveText(['받는 방법', '환불', '다시 받기', '받기가 안 될 때']);
    await page.screenshot({ path: info.outputPath('notices-download-template-1440.png'), fullPage: true });
    await own.getByRole('button', { name: '닫기' }).click();
    expect((await mockState()).shop.notices.filter((d: { kind: string }) => d.kind === 'download')).toEqual([]);

    // Activation stays the separate, explicit step (note + review check). With a download notice active (TEST ONLY
    // fixture), the activated template opens ordering and customers see exactly the Studio preview.
    await control({ consent: true });
    await page.goto('/studio/settings/notices');
    await purchase.locator(`[data-notice-row="${purchaseId}"]`).getByRole('button', { name: '편집·활성화' }).click();
    const panel = purchase.locator(`[data-activate="${purchaseId}"]`);
    await panel.getByLabel(/승인 기록/).fill('TEST ONLY 합성 승인 기록');
    await panel.getByRole('checkbox').check();
    await panel.getByRole('button', { name: '이 버전 활성화' }).click();
    await expect(page.getByRole('status').filter({ hasText: `버전 ${purchaseId}을(를) 활성화했습니다` })).toBeVisible();
    await expect(purchase.locator(`[data-notice-view="${purchaseId}"]`)).toContainText('활성 (고객에게 표시 중)');
    const studioMarkup = await purchase.locator('[data-notice-preview] [data-customer-notice="purchase"]').innerHTML();

    await page.goto('/books/bimoji-monthly-01');
    const form = page.locator('form', { has: page.getByRole('heading', { name: '계좌이체로 주문' }) });
    const customer = form.locator('[data-customer-notice="purchase"]');
    expect(await customer.innerHTML()).toBe(studioMarkup);
    await expect(customer.locator('h5')).toHaveText(['상품', '이용 범위', '결제와 입금 기한', '취소와 환불', '문의']);
    await expect(form.getByRole('checkbox')).toHaveAttribute('required', '');
    await expect(form).toContainText('위 구매 안내를 확인하고 주문합니다.');
    await expect(form.locator('input[name="consentDocument"]')).toHaveValue(purchaseId);
    await expect(form).not.toContainText(purchaseId);
    await customer.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath('checkout-notice-1440.png'), fullPage: true });
    await page.setViewportSize({ width: 360, height: 740 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await form.screenshot({ path: info.outputPath('checkout-notice-360.png') });

    // The order records the version it accepted; the order page shows that text with the same layout.
    await form.getByRole('radio', { name: '테스트은행' }).check();
    await form.getByLabel('입금자명').fill('합성 입금자');
    await form.getByRole('checkbox').check();
    await form.getByRole('button', { name: '₩1,500 주문하기' }).click();
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
    await expect(page.locator(`main [data-consent-document="${purchaseId}"]`)).toContainText('구매 안내 동의 · ');
    await expect(page.locator('main')).not.toContainText(purchaseId);
    const accepted = page.locator('[data-accepted-notice]');
    await accepted.locator('summary').click();
    await expect(accepted.locator('h5')).toHaveText(['상품', '이용 범위', '결제와 입금 기한', '취소와 환불', '문의']);
    expect((await mockState()).shop.shopOrders[0].consent_doc).toBe(purchaseId);

    // Studio at 360 px: template editor and preview in one column.
    await page.goto('/studio/settings/notices');
    await download.getByRole('button', { name: '기본 안내문으로 새 초안' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.screenshot({ path: info.outputPath('notices-template-360.png'), fullPage: true });
    await context.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('DIARY-03: homepage diary block, /diaries duration filter and diary wording from the database (local mock)', async ({ browser }, info) => {
  test.setTimeout(120_000);
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  const context = await browser.newContext({ baseURL: 'http://127.0.0.1:3277', viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const noOverflow = async (width: number) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  try {
    // Homepage: the diary block shows the five covers of the series and links to the catalog; nothing purchasable (DEC-090).
    await page.goto('/');
    const heading = page.getByRole('heading', { name: '하루를 모으는 다이어리', level: 3 });
    await expect(heading).toBeVisible();
    const covers = page.locator('main img[src*="covers%2Fdiary-"], main img[src*="/covers/diary-"]');
    await expect(covers).toHaveCount(5);
    for (const cover of await covers.all()) await cover.scrollIntoViewIfNeeded();
    await expect.poll(() => covers.evaluateAll((list) => list.every((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0))).toBe(true);
    // Three covers, then two.
    const rows = await covers.evaluateAll((list) => list.map((img) => Math.round(img.getBoundingClientRect().top + scrollY)));
    expect([...new Set(rows)].map((top) => rows.filter((row) => row === top).length)).toEqual([3, 2]);
    await expect(page.getByRole('link', { name: '다이어리 고르기' })).toHaveAttribute('href', '/diaries');
    await expect(page.locator('main')).not.toContainText('₩');
    await expect(page.locator('main a[href^="/products/"]')).toHaveCount(0);
    for (const width of [1440, 360]) {
      await page.setViewportSize({ width, height: width === 360 ? 740 : 900 });
      await page.goto('/');
      await noOverflow(width);
    }
    await page.goto('/diaries');
    await expect(page.getByRole('heading', { name: '판매 준비 중' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: '다이어리 고르기' })).toHaveCount(0);
    await noOverflow(360);
    await page.screenshot({ path: info.outputPath('diaries-empty-360.png'), fullPage: true });

    // Three synthetic published diaries: a verified edition on sale, a verified edition without a price, and another file.
    const asset = { id: '2c2c2c2c-0000-4000-8000-00000000c901', object_path: 'test/synthetic-diary.pdf', byte_length: 1000, sha256: 'a'.repeat(64) };
    const base = { status: 'published', category: 'diary', month_from: null, month_to: null, issue_year: null, issue_month: null, verified: true };
    await control({ shop: { addProducts: [
      { ...base, id: '1b1b1b1b-0000-4000-8000-00000000b901', slug: 'diary-000101', title: '합성 1년 다이어리 2027', description: 'TEST ONLY diary', cover_path: '/covers/diary-1year-dated-2027-sage.jpg',
        sort_order: 10, price_krw: 3000, duration_months: 12, dated: true, year_from: 2027, year_to: null, colour: 'sage', asset },
      { ...base, id: '1b1b1b1b-0000-4000-8000-00000000b902', slug: 'diary-000102', title: '합성 6개월 다이어리', description: 'TEST ONLY diary', cover_path: '/covers/diary-6month-undated-oatmeal.jpg',
        sort_order: 11, price_krw: null, duration_months: 6, dated: false, year_from: null, year_to: null, colour: 'oatmeal', asset: { ...asset, id: '2c2c2c2c-0000-4000-8000-00000000c902' } },
      { ...base, id: '1b1b1b1b-0000-4000-8000-00000000b903', slug: 'diary-000103', title: '합성 다른 다이어리', description: 'TEST ONLY diary', cover_path: null,
        sort_order: 12, price_krw: 2000, duration_months: 18, dated: false, year_from: null, year_to: null, colour: '라벤더', asset: { ...asset, id: '2c2c2c2c-0000-4000-8000-00000000c903' } },
    ] } });
    await page.setViewportSize({ width: 1440, height: 900 });
    // /diaries: duration filter built from the listed diaries; colours by name.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/diaries');
    const filters = page.getByRole('navigation', { name: '다이어리 고르기' });
    await expect(filters.getByRole('list', { name: '기간' }).getByRole('link')).toHaveText(['전체', '6개월', '1년', '18개월']);
    await expect(filters.getByRole('list', { name: '색상' }).getByRole('link')).toHaveText(['전체', '오트밀', '세이지', '라벤더']); // stored codes in order, shown by name
    await filters.getByRole('link', { name: '1년', exact: true }).click();
    await expect(page).toHaveURL(/duration=12/);
    await expect(page.getByRole('link', { name: /합성 1년 다이어리 2027/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /합성 6개월 다이어리/ })).toHaveCount(0);
    await expect(filters.getByRole('link', { name: '1년', exact: true })).toHaveAttribute('aria-current', 'true');
    for (const width of [1440, 360]) {
      await page.setViewportSize({ width, height: width === 360 ? 740 : 900 });
      await page.goto('/diaries');
      await noOverflow(width);
      for (const img of await page.locator('main img').all()) await img.scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath(`diaries-published-${width}.png`), fullPage: true });
    }

    // Phones (session 47): a compact 필터 disclosure and removable chips; same URLs; back navigation; an unavailable
    // selection stays applied and is named instead of being dropped.
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/diaries?duration=12');
    await expect(page.getByRole('navigation', { name: '다이어리 고르기', exact: true })).toBeHidden();
    const chips = page.getByRole('list', { name: '적용한 조건' });
    await expect(chips.getByRole('listitem')).toHaveText(['1년✕']);
    const sheet = page.locator('details', { has: page.locator('summary', { hasText: '필터' }) });
    await expect(sheet.locator('summary')).toContainText(/필터\s*1개 적용\s*결과 \d+개/);
    await sheet.locator('summary').click();
    const phoneFilters = page.getByRole('navigation', { name: '다이어리 고르기 (모바일)' });
    await expect(phoneFilters.getByRole('link', { name: '1년', exact: true })).toHaveAttribute('aria-current', 'true');
    await phoneFilters.getByRole('link', { name: '6개월', exact: true }).click();
    await expect(page).toHaveURL(/duration=6(&|$)/);
    await page.goBack();
    await expect(page).toHaveURL(/duration=12(&|$)/);
    await chips.getByRole('link', { name: '1년 조건 빼기' }).click();
    await expect(page).toHaveURL(/\/diaries$/);
    await page.goto('/diaries?duration=36');
    await expect(chips.getByRole('listitem').first()).toContainText('3년 · 지금 없음');
    await expect(page.getByText('지금 목록에 없는 조건이 있습니다.')).toBeVisible();
    await expect(page).toHaveURL(/duration=36/);
    await noOverflow(360);
    await page.screenshot({ path: info.outputPath('diaries-filters-phone-360.png') });

    // Product pages: the page size only for a verified edition; usage scope on every diary.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/products/diary-000101');
    // Details matching the inspected series do not prove the uploaded file: no dimensions on the product page.
    await expect(page.getByText('디지털 다이어리 · PDF · 결제 확인 후 내 서재에서 받기')).toBeVisible();
    await expect(page.locator('main')).not.toContainText('600×800');
    await expect(page.locator('main')).not.toContainText('책갈피');
    const usage = page.locator('section', { has: page.getByRole('heading', { name: '파일과 이용 안내' }) });
    await expect(usage).toContainText('개인 용도로 인쇄할 수 있습니다');
    await expect(usage).toContainText('공유하거나 재판매·재배포할 수 없습니다');
    await expect(page.getByText('색상 세이지')).toBeVisible();
    await expect(page.locator('[data-diary-buy]').getByRole('link', { name: '구매하기' })).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/GoodNotes|굿노트|아이패드|iPad/);
    for (const width of [1440, 360]) {
      await page.setViewportSize({ width, height: width === 360 ? 740 : 900 });
      await page.goto('/products/diary-000101');
      await noOverflow(width);
      await page.screenshot({ path: info.outputPath(`product-diary-verified-${width}.png`), fullPage: true });
    }
    await page.goto('/products/diary-000103');
    await expect(page.locator('body')).not.toContainText('600×800');
    await expect(page.locator('body')).not.toContainText('책갈피');
    await expect(page.getByText('디지털 다이어리 · PDF · 결제 확인 후 내 서재에서 받기')).toBeVisible();
    await expect(page.getByText('개인 용도로 인쇄할 수 있습니다')).toBeVisible();
    // Workbooks keep their own format wording.
    await page.goto('/books/bimoji-monthly-01');
    await expect(page.locator('body')).toContainText('A4 PDF');
    await expect(page.locator('body')).not.toContainText('600×800');
  } finally {
    await context.close();
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('STUDIO-LIST-01: product list — canonical URLs and the edit route, contextual filters, explicit selection scope, bulk status and languages with exact previews; authorization and origin checks (local mock)', async ({ browser }, info) => {
  test.setTimeout(300_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  const product = async (slug: string) => (await mockState()).shop.shopProducts.find((p: { slug: string }) => p.slug === slug);
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  // TEST ONLY: the 55 synthetic diaries (diary-000001 published at 10,000; diary-000002/3 ready drafts at 10,000), plus two
  // synthetic handwriting workbooks, one with confirmed-style languages already set and one 미설정.
  const editions = seriesEditions();
  const diaries = editions.map((e, i) => seriesProduct(e, i, { series: null,
    ...(i === 0 ? { status: 'published', price_krw: 10000 } : i <= 2 ? { price_krw: 10000 } : {}) }));
  const workbook = (n: number, extra: Record<string, unknown>) => ({ id: `7a7a7a7a-0000-4000-8000-${String(n).padStart(12, '0')}`, slug: `handwriting-00000${n}`,
    title: `TEST ONLY 손글씨 교재 ${n}`, description: 'TEST ONLY', cover_path: '/covers/bimoji-monthly-01.jpg', sort_order: 2000 + n, price_krw: null, status: 'draft',
    category: 'handwriting', duration_months: null, dated: null, year_from: null, month_from: null, year_to: null, month_to: null, colour: null, issue_year: null,
    issue_month: null, series: null, target_language: null, explanation_language: null, ...extra });
  await control({ shop: { addProducts: [...diaries, workbook(1, { target_language: 'ja', explanation_language: 'ko', issue_month: 2 }), workbook(2, {})] } });
  const manifest = JSON.parse(readFileSync(join(process.cwd(), '.next/server/server-reference-manifest.json'), 'utf8')) as
    { node: Record<string, { filename: string; exportedName: string; workers: Record<string, unknown> }> };
  const actionId = (file: string, name: string) => Object.entries(manifest.node).find(([, entry]) => entry.filename === file && entry.exportedName === name)![0];
  const callAction = async (page: Page, file: string, name: string, args: unknown[], origin = app) => {
    const response = await page.request.post(actionPage(manifest.node[actionId(file, name)].workers), {
      headers: { 'Next-Action': actionId(file, name), Origin: origin }, maxRedirects: 0, multipart: { 0: JSON.stringify([...args, '$K1']), '1_title': 'forged' },
    });
    expect(response.headers()['x-nextjs-action-not-found'], `${name} ran`).toBeUndefined();
    return response;
  };
  // Every product mutation reachable from Studio, called directly with tampered, mixed target lists.
  const mutations: [string, string, unknown[]][] = [
    ['app/[locale]/studio/products/status-actions.ts', 'setProductsStatus', [['diary-000001', 'missing-product', 'bimoji-monthly-01'], 'archived']],
    ['app/[locale]/studio/products/status-actions.ts', 'setProductsLanguage', [['handwriting-000002', 'diary-000002'], 'target', 'en']],
    ['app/[locale]/studio/products/batch-actions.ts', 'publishSelected', [['diary-000002', 'diary-000003']]],
    ['app/[locale]/studio/products/batch-actions.ts', 'openBatch', ['5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c', 'forged', [], '5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5d']],
    ['app/[locale]/studio/products/batch-actions.ts', 'batchState', ['5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c']],
    ['app/[locale]/studio/products/actions.ts', 'setSeriesMembers', ['coconenne-diary', ['diary-000002'], []]],
    ['app/[locale]/studio/products/actions.ts', 'applySeriesPrices', ['coconenne-diary', { 12: 1 }, {}]],
    ['app/[locale]/studio/products/actions.ts', 'updateProduct', ['diary-000002']],
    ['app/[locale]/studio/actions.ts', 'setProductStatus', ['diary-000002', 'published']],
    ['app/[locale]/studio/actions.ts', 'setProductPrice', ['diary-000002']],
  ];
  const writes = ['studio_set_products_status', 'studio_set_product_language', 'studio_publish_products', 'studio_import_open', 'studio_import_state',
    'studio_set_series', 'studio_series_prices', 'studio_update_product', 'set_product_status', 'studio_set_product_price'];
  const attempted = async () => (await mockState()).rpc.map((call: { name: string }) => call.name).filter((name: string) => writes.includes(name));
  const snapshot = async () => (await mockState()).shop.shopProducts.map((p: Record<string, unknown>) => [p.slug, p.status, p.price_krw, p.series, p.target_language ?? null]);
  const before = await snapshot();

  // 1. Signed out: page and actions. The edit route redirects to login with the route as the return path.
  const anonymous = await browser.newContext({ baseURL: app });
  const anonPage = await anonymous.newPage();
  const signedOut = await anonPage.request.get('/studio/products/diary-000001?category=diary', { maxRedirects: 0 });
  expect([signedOut.status(), signedOut.headers().location]).toEqual([307, '/login?next=%2Fstudio%2Fproducts%2Fdiary-000001']);
  for (const [file, name, args] of mutations) expect((await callAction(anonPage, file, name, args)).status(), name).toBeLessThan(500);
  await anonymous.close();
  // 2. A signed-in customer (no grant): 403 with no product or batch detail; actions refused.
  const customer = await browser.newContext({ baseURL: app });
  const customerPage = await customer.newPage();
  await customerPage.goto('/login?next=%2Fstudio%2Fproducts');
  await customerPage.getByRole('button', { name: 'Google로 계속하기' }).click();
  await customerPage.waitForURL(signedIn);
  await customerPage.waitForLoadState('networkidle');
  for (const path of ['/studio/products/diary-000001', '/studio/products?category=diary&status=draft', '/studio/products/bulk/5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c']) {
    expect((await customerPage.goto(path))?.status(), path).toBe(403);
    const text = await customerPage.locator('main').innerText();
    expect(text, path).not.toMatch(/TEST ONLY|diary-0000|다이어리 12개월|import|batch/i);
  }
  for (const [file, name, args] of mutations) expect((await callAction(customerPage, file, name, args)).status(), name).toBeLessThan(500);
  // 3. The same account with a grant but no second factor (aal1): the second-factor step, keeping the edit route; actions refused.
  await control({ grant: { enroll_until: null, revoked: false } });
  await customerPage.goto('/studio/products/diary-000001');
  await expect(customerPage).toHaveURL(`${app}/studio/mfa?next=${encodeURIComponent('/studio/products/diary-000001')}`);
  for (const [file, name, args] of mutations) expect((await callAction(customerPage, file, name, args)).status(), name).toBeLessThan(500);
  await customer.close();
  expect(await attempted()).toEqual([]);
  expect(await snapshot()).toEqual(before);
  await control({ grant: null, resetMfa: true });

  // 4. Fully authorized operator.
  const { context, page } = await operatorPage(browser, app, '/studio/products');
  try {
    // A forged Origin: Next.js refuses the server action before it runs; nothing changes.
    const forged = await callAction(page, 'app/[locale]/studio/products/status-actions.ts', 'setProductsStatus', [['diary-000002'], 'archived'], 'https://evil.example');
    expect(forged.status()).toBeGreaterThanOrEqual(400);
    expect((await product('diary-000002')).status).toBe('draft');
    expect(await attempted()).toEqual([]);

    // Canonical URLs: empty and default values go, keys take one order; old ?edit= links become the edit route.
    await page.goto('/studio/products?colour=&status=&range=30d&category=diary');
    await expect(page).toHaveURL(`${app}/studio/products?category=diary`);
    await page.goto('/studio/products?edit=diary-000002&tab=basic&category=diary');
    await expect(page).toHaveURL(`${app}/studio/products/diary-000002?category=diary`);
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.goto('/studio/products/no-such-product?category=diary');
    await expect(page.getByRole('alert').filter({ hasText: '찾을 수 없습니다' })).toBeVisible();
    expect((await page.goto('/studio/products/bulk/../../evil'))?.status()).toBe(404);

    // Contextual filters: the category decides which fields exist; counts are the server's.
    await page.goto('/studio/products');
    const filters = page.getByRole('form', { name: '상품 필터' });
    await expect(page.getByRole('status').filter({ hasText: '조건에 맞는 상품' })).toContainText('조건에 맞는 상품 58개 · 전체 58개');
    await expect(filters.getByRole('combobox', { name: '학습 언어' })).toHaveCount(0);
    await expect(filters.getByRole('combobox', { name: '기간' })).toHaveCount(0);
    await filters.getByRole('combobox', { name: '분류' }).selectOption('handwriting');
    await expect(filters.getByRole('combobox', { name: '학습 언어' })).toBeVisible();
    await expect(filters.getByRole('combobox', { name: '기간' })).toHaveCount(0);
    await filters.getByRole('combobox', { name: '학습 언어' }).selectOption('none');
    await filters.getByRole('button', { name: '필터 적용' }).click();
    await expect(page).toHaveURL(`${app}/studio/products?category=handwriting&target=none`);
    // bimoji-monthly-01 and handwriting-000002 have no languages: 미설정 keeps them visible; nothing was inferred from titles.
    await expect(page.getByRole('status').filter({ hasText: '조건에 맞는 상품' })).toContainText('조건에 맞는 상품 2개 · 전체 58개');
    await expect(page.getByRole('list', { name: '적용한 필터' })).toContainText('학습 언어: 미설정');
    await page.goBack();
    await expect(page).toHaveURL(`${app}/studio/products`);
    await page.goForward();
    await expect(page).toHaveURL(`${app}/studio/products?category=handwriting&target=none`);
    await page.getByRole('link', { name: '학습 언어: 미설정 조건 빼기' }).click();
    await expect(page).toHaveURL(`${app}/studio/products?category=handwriting`);

    // After a result the list refreshes itself. An address opened while that is still loading loses in WebKit: the cancelled
    // refresh makes Next.js load the old address again. So there the refresh is awaited before going elsewhere (not in
    // Chromium, where the wait sometimes never ended and the race was not seen).
    const listRefresh = () => !isWebKit(page) ? Promise.resolve(null) : page.waitForResponse((response) => {
      const headers = response.request().headers();
      return response.request().method() === 'GET' && headers.rsc === '1' && !headers['next-router-prefetch'] && new URL(response.url()).pathname === '/studio/products';
    }).then((response) => response.finished());
    // Languages: a reviewed selection; target and explanation are separate; non-workbooks are never changed.
    const bulk = page.getByRole('group', { name: '상품 선택' });
    await page.getByRole('checkbox', { name: 'TEST ONLY 손글씨 교재 1 선택' }).check();
    await page.getByRole('checkbox', { name: 'TEST ONLY 손글씨 교재 2 선택' }).check();
    await expect(bulk.getByRole('status')).toContainText('선택 2개');
    const languages = page.getByRole('group', { name: '교재 언어 바꾸기' });
    await languages.getByRole('combobox', { name: '바꿀 언어 항목' }).selectOption('target');
    await languages.getByRole('combobox', { name: '새 언어 값' }).selectOption('ja');
    await languages.getByRole('button', { name: '확인하기…' }).click();
    const preview = page.getByRole('region', { name: '적용 전 확인' });
    await expect(preview).toContainText('선택 2개를 모두 보냅니다 — 바뀔 예정 1개 · 이미 그 값 1개.');
    await expect(preview.getByRole('row', { name: /손글씨 교재 2/ })).toContainText('미설정일본어');
    let refreshed = listRefresh();
    await preview.getByRole('button', { name: '선택한 2개 학습 언어 적용' }).click();
    await expect(page.getByRole('status').filter({ hasText: '학습 언어 적용 결과' })).toContainText('보낸 2개: 바뀜 1 · 그대로 1');
    expect([(await product('handwriting-000002')).target_language, (await product('handwriting-000002')).explanation_language]).toEqual(['ja', null]);
    await page.screenshot({ path: info.outputPath('list-languages.png') });
    expect(await refreshed).toBeNull();

    // Selection scope: this page, every matching product, other pages and a filter change.
    await page.goto('/studio/products?category=diary');
    await expect(page.getByRole('navigation', { name: '상품 목록 페이지' })).toContainText('1–25 / 55개');
    await bulk.getByRole('button', { name: '이 페이지 25개 선택' }).click();
    await expect(bulk.getByRole('status')).toContainText('선택 25개 · 이 페이지 25개 · 조건에 맞는 전체 55개');
    await page.getByRole('navigation', { name: '상품 목록 페이지' }).getByRole('link', { name: '2쪽' }).click();
    await expect(page).toHaveURL(`${app}/studio/products?category=diary&page=2`);
    await expect(bulk.getByRole('status')).toContainText('선택 25개 · 이 페이지 0개 · 다른 페이지 25개 포함');
    await bulk.getByRole('button', { name: '조건에 맞는 전체 55개 선택' }).click();
    await expect(bulk.getByRole('status')).toContainText('선택 55개');
    await page.reload();
    await expect(bulk.getByRole('button', { name: /^이 페이지 \d+개 선택$/ })).toBeEnabled();
    await expect(bulk.getByRole('status')).toContainText('선택 55개'); // kept in this tab for the same filters
    const ready = () => expect(bulk.getByRole('button', { name: /^이 페이지 \d+개 선택$/ })).toBeEnabled(); // hydrated, stored selection read
    await page.goto('/studio/products?category=diary&status=draft');
    await ready();
    await expect(bulk.getByRole('status')).toContainText('선택 0개'); // another scope never inherits it
    await page.goto('/studio/products?category=diary');
    await ready();
    await expect(bulk.getByRole('status')).toContainText('선택 0개'); // and visiting another scope discarded it

    // Publish: the preview names every product, current and proposed state and known blockers; readiness is re-checked
    // at apply time (diary-000003 loses its price after the preview).
    for (const slug of ['diary-000001', 'diary-000002', 'diary-000003', 'diary-000004']) await page.getByRole('checkbox', { name: new RegExp(`^${(await product(slug)).title} 선택$`) }).check();
    await page.getByRole('button', { name: '공개로 변경…' }).click();
    await expect(preview).toContainText('선택한 4개를 공개로 바꿉니다');
    await expect(preview).toContainText('선택 4개를 모두 보냅니다 — 바뀔 예정 2개 · 이미 그 상태 1개 · 공개 불가 예상 1개. 서버가 상품마다 지금 상태를 다시 확인해 적용합니다.');
    await expect(preview.getByRole('row', { name: new RegExp((await product('diary-000001')).title) })).toContainText('그대로 (이미 해당 상태)');
    await expect(preview.getByRole('row', { name: new RegExp((await product('diary-000004')).title) })).toContainText('공개 불가 예상');
    await page.screenshot({ path: info.outputPath('list-publish-preview.png') });
    // Both directions after the preview: diary-000003 loses its price (blocked), diary-000004 gets a price (published).
    await control({ shop: { patchProduct: { slug: 'diary-000003', price_krw: null } } });
    await control({ shop: { patchProduct: { slug: 'diary-000004', price_krw: 10000 } } });
    const sentBefore = (await mockState()).rpc.filter((call: { name: string }) => call.name === 'studio_set_products_status').length;
    await preview.getByRole('button', { name: '선택한 4개 검사·공개' }).click();
    const outcome = page.getByRole('status').filter({ hasText: '적용 결과' });
    await expect(outcome).toContainText('보낸 4개: 바뀜 2 · 이미 그 상태 1 · 공개 불가 1');
    // Exactly the four selected products were submitted, in one call, for the server's per-product check.
    const sent = (await mockState()).rpc.filter((call: { name: string }) => call.name === 'studio_set_products_status').slice(sentBefore);
    expect(sent.map((call: { args: { p_slugs: string[]; p_status: string } }) => [[...call.args.p_slugs].sort(), call.args.p_status]))
      .toEqual([[['diary-000001', 'diary-000002', 'diary-000003', 'diary-000004'], 'published']]);
    await expect(page.getByRole('list', { name: '바뀌지 않은 상품' })).toContainText((await product('diary-000003')).title);
    expect([(await product('diary-000002')).status, (await product('diary-000003')).status, (await product('diary-000004')).status]).toEqual(['published', 'draft', 'published']);
    await expect(bulk.getByRole('status')).toContainText('선택 1개'); // the blocked product stays selected for a retry

    // Archive with a lost answer: "결과 확인 필요", then a safe resend reports the real state.
    await bulk.getByRole('button', { name: '선택 해제' }).click();
    await page.getByRole('checkbox', { name: new RegExp(`^${(await product('diary-000002')).title} 선택$`) }).check();
    await page.getByRole('button', { name: '보관으로 변경…' }).click();
    await expect(preview).toContainText('이미 받은 주문, 입금 확인, 구매한 상품의 다운로드와 다운로드 기록은 그대로입니다');
    await control({ shop: { loseStatus: true } });
    await preview.getByRole('button', { name: '선택한 1개 보관으로 변경' }).click();
    await expect(page.getByRole('status').filter({ hasText: '결과 확인 필요' })).toBeVisible();
    expect((await product('diary-000002')).status).toBe('archived');
    refreshed = listRefresh();
    await page.getByRole('button', { name: '같은 요청 다시 보내기' }).click();
    await expect(outcome).toContainText('보낸 1개: 바뀜 0 · 이미 그 상태 1');
    expect(await refreshed).toBeNull();

    // The edit route keeps the list (filters, page, scroll); back/forward open and close it; refresh keeps it.
    await page.goto('/studio/products?category=diary&page=2');
    const manage = page.getByRole('link', { name: `${(await product('diary-000030')).title} 관리` });
    await manage.scrollIntoViewIfNeeded();
    await manage.click();
    await expect(page).toHaveURL(`${app}/studio/products/diary-000030?category=diary&page=2`);
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.reload();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(`${app}/studio/products?category=diary&page=2`);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.goForward();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: '닫기' }).click();
    await expect(page).toHaveURL(`${app}/studio/products?category=diary&page=2`);

    // 360 px: one filter button with the applied count, chips, no sideways overflow.
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/studio/products?category=diary&status=draft');
    await expect(page.getByRole('button', { name: '필터 · 2개 적용' })).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('form', { name: '상품 필터' })).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('button', { name: '필터 · 2개 적용' }).click();
    await expect(page.getByRole('form', { name: '상품 필터' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath('list-360-filters.png'), fullPage: false });
    // Every RPC the operator made went through the operator functions; history shows each change once.
    const audit = (await mockState()).audit.filter((row: { kind: string }) => row.kind === 'product_status' || row.kind === 'product_language');
    expect(audit.map((row: { kind: string; detail: { slug: string; to: string } }) => [row.kind, row.detail.slug, row.detail.to])).toEqual([
      ['product_language', 'handwriting-000002', 'ja'], ['product_status', 'diary-000002', 'published'], ['product_status', 'diary-000004', 'published'],
      ['product_status', 'diary-000002', 'archived']]);
  } finally {
    await context.close();
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('STUDIO-DL-01: downloads show who and how often — 사용자 column, activity timeline, search with result/date filters, per-customer totals, drill-down keeping filters, paging, missing identity, access and fallback (local mock)', async ({ browser }) => {
  test.setTimeout(240_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const { syntheticDownloadAttempts, syntheticSaves, syntheticCustomers: c } = await import('./support/download-fixture.mjs');
  const seeded = syntheticDownloadAttempts();
  await control({ provider: 'google', resetMfa: true, grant: null, products: [], rpc: [], shop: 'reset', downloadsMissing: false, downloadAttempts: seeded, downloadSaves: syntheticSaves(seeded) });
  const asked = async () => (await (await fetch(`${mock}/__state`)).json()).rpc.filter((call: { name: string }) => call.name.startsWith('studio_download_'));

  // Signed out: login with the downloads screen as the return path; a customer gets 403 and no identity; no identity function called.
  const anonymous = await browser.newContext({ baseURL: app });
  const signedOut = await anonymous.request.get('/studio/downloads?q=haneul', { maxRedirects: 0 });
  expect(signedOut.status()).toBe(307);
  expect(signedOut.headers().location).toContain('/login?next=');
  await anonymous.close();
  const customer = await browser.newContext({ baseURL: app });
  const customerPage = await customer.newPage();
  await customerPage.goto('/login?next=%2F');
  await customerPage.getByRole('button', { name: 'Google로 계속하기' }).click();
  await customerPage.waitForURL(signedIn);
  await customerPage.waitForLoadState('networkidle');
  expect((await customerPage.goto('/studio/downloads'))?.status()).toBe(403);
  expect(await customerPage.locator('main').innerText()).not.toMatch(/example\.test|TEST 합성/);
  await customer.close();
  expect(await asked()).toEqual([]);
  // A direct call without an operator session is refused by the function itself (mirrors CN_ADMIN_REQUIRED in SQL).
  const direct = await fetch(`${mock}/rest/v1/rpc/studio_download_customers`, { method: 'POST', body: JSON.stringify({ p_from: '2026-01-01', p_to: '2026-12-31', p_offset: 0, p_limit: 25 }) });
  expect(direct.ok).toBe(false);
  expect(JSON.stringify(await direct.json())).not.toContain('example.test');

  const { context, page } = await operatorPage(browser, app, '/studio/downloads');
  try {
    await page.goto('/studio/downloads');
    const totals = page.locator('[data-download-totals]');
    // 36 attempts by 5 customers on 6 orders, 3 verified receipts; all identities are shown, missing ones said plainly.
    await expect(totals).toContainText('사용자 5명');
    await expect(totals).toContainText('주문 6건');
    await expect(totals).toContainText('다운로드 시도 36건');
    await expect(totals).toContainText('전체 파일 수신 확인 3건');
    await expect(page.locator('[data-download-scope]')).toContainText('최근 30일');
    const customerRows = page.locator('[data-download-customers] tbody tr');
    await expect(customerRows).toHaveCount(5);
    const kim = page.locator(`[data-customer-row="${c.kim.id}"]`);
    await expect(kim.locator('td')).toHaveText(['2건', '3건', '2건', /\d{1,2}\.\d{1,2} \d{2}:\d{2}/, '시도 보기']);
    await expect(page.locator(`[data-customer-row="${c.noName.id}"]`)).toContainText('이름 없음');
    await expect(page.locator(`[data-customer-row="${c.noEmail.id}"]`)).toContainText('이메일 없음');
    const attempts = page.locator('[data-download-attempts]');
    await expect(attempts.getByRole('columnheader')).toHaveText(['주문', '사용자', '교재', /시도 시각/, '결과', '수신 확인 시각']);
    await expect(attempts.locator('tbody tr')).toHaveCount(25);
    await expect(attempts.getByRole('navigation', { name: '목록 페이지' })).toBeVisible();

    // Search by order number: one order received twice → 1 order, 2 attempts, 2 receipts.
    await page.getByRole('searchbox', { name: '사용자·주문 검색' }).fill('testa001');
    await page.getByRole('button', { name: '필터 적용' }).click();
    await expect(page).toHaveURL(/q=testa001/);
    await expect(totals).toContainText('사용자 1명');
    await expect(totals).toContainText('주문 1건');
    await expect(totals).toContainText('다운로드 시도 2건');
    await expect(totals).toContainText('전체 파일 수신 확인 2건');
    await expect(page.locator('[data-download-scope]')).toContainText('검색: “testa001”');
    await expect(page.getByText('위 지표는 기간·교재 기준이며')).toBeVisible();

    // Search by email combined with the result filter and a 7-day range.
    await page.goto('/studio/downloads?range=7d&q=HANEUL.TEST&result=unverified');
    await expect(totals).toContainText('다운로드 시도 1건');
    await expect(attempts.locator('tbody tr')).toHaveCount(1);
    await expect(attempts.locator('tbody tr')).toContainText('CN-261202-TESTA002');
    await expect(page.locator('[data-download-scope]')).toContainText('결과: 확인 없이 종료');
    // Name search, case and spacing tolerant; a search with no match says so.
    await page.goto('/studio/downloads?q=%20%20TEST%20%ED%95%A9%EC%84%B1%20%EC%B5%9C%EB%85%B8%EC%9D%84%20');
    await expect(totals).toContainText('다운로드 시도 30건');
    await page.goto('/studio/downloads?q=nobody');
    await expect(page.getByText('조건에 맞는 사용자가 없습니다.')).toBeVisible();
    await expect(page.getByText('조건에 맞는 다운로드 시도가 없습니다.')).toBeVisible();

    // Drill-down keeps range, result and search; "모든 사용자 보기" removes only the customer.
    await page.goto('/studio/downloads?range=30d&result=unverified');
    await page.locator(`[data-customer-row="${c.busy.id}"]`).getByRole('link', { name: /시도 보기/ }).click();
    await expect(page).toHaveURL(new RegExp(`result=unverified.*customer=${c.busy.id}|customer=${c.busy.id}.*result=unverified`));
    await expect(page.locator('[data-selected-customer]')).toContainText('TEST 합성 최노을');
    await expect(attempts.locator('tbody tr')).toHaveCount(25);
    await expect(page.locator(`[data-customer-row="${c.busy.id}"]`)).toHaveAttribute('aria-current', 'true');
    // Page 2 of that customer's 30 attempts keeps every filter.
    await attempts.getByRole('navigation', { name: '목록 페이지' }).getByRole('link', { name: '2' }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page).toHaveURL(/customer=/);
    await expect(page).toHaveURL(/result=unverified/);
    await expect(attempts.locator('tbody tr')).toHaveCount(5);
    await expect(attempts.locator('tbody tr')).toContainText(Array(5).fill('noeul.test@example.test'));
    await page.locator('[data-selected-customer]').getByRole('link', { name: '모든 사용자 보기' }).click();
    await expect(page).not.toHaveURL(/customer=/);
    await expect(page).toHaveURL(/result=unverified/);
    // A malformed customer id is ignored rather than sent to the database.
    await control({ rpc: [] });
    await page.goto(`/studio/downloads?customer=not-a-uuid&q=${'%27'.repeat(3)}`);
    expect((await asked()).every((call: { args: Record<string, unknown> }) => call.args.p_customer === null)).toBe(true);

    // Activity timeline, from one customer's attempts, keeping every filter.
    await page.goto(`/studio/downloads?range=30d&q=testa001&customer=${c.kim.id}`);
    await expect(totals).toContainText('주문 1건');
    await expect(totals).toContainText('다운로드 시도 2건');
    await expect(totals).toContainText('전체 파일 수신 확인 2건');
    await page.locator('[data-selected-customer]').getByRole('link', { name: '이 사용자의 활동 기록 보기' }).click();
    await expect(page).toHaveURL(/view=activity/);
    for (const kept of ['range=30d', 'q=testa001', `customer=${c.kim.id}`]) await expect(page).toHaveURL(new RegExp(kept));
    const counts = page.locator('[data-activity-counts]');
    // 1 order, 2 attempts, 2 receipts — plus one separate PDF 저장 click event.
    await expect(counts).toContainText('활동 5건 = 파일 받기 요청 2건 + 파일 수신 완료 2건 + PDF 저장 클릭 1건');
    const events = page.locator('[data-activity] tbody tr');
    await expect(events).toHaveCount(5);
    expect(await events.evaluateAll((rows) => rows.map((row) => row.getAttribute('data-activity-kind')))).toEqual(['request', 'receipt', 'request', 'receipt', 'save']);
    const times = await events.locator('time').evaluateAll((els) => els.map((el) => el.getAttribute('datetime')!));
    expect(times).toEqual([...times].sort());
    await expect(events.first().locator('time')).toHaveText(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} KST$/);
    const saveRow = page.locator('[data-activity-kind="save"]');
    await expect(saveRow).toContainText('PDF 저장 클릭');
    await expect(saveRow).toContainText('브라우저 보고');
    await expect(saveRow).toContainText('저장 여부 모름');
    await expect(page.locator('[data-activity-kind="receipt"]').first()).toContainText('서버 검증');
    await expect(page.locator('[data-save-note]')).toContainText('파일이 기기에 저장되었다는 뜻이 아닙니다');
    await expect(page.locator('[data-save-note]')).toContainText('그 이전의 클릭은 남아 있지 않습니다');
    // Newest first, then back; the filters stay.
    await page.getByRole('link', { name: '최신순으로 보기' }).click();
    await expect(page).toHaveURL(/order=newest/);
    expect(await events.evaluateAll((rows) => rows.map((row) => row.getAttribute('data-activity-kind')))).toEqual(['save', 'receipt', 'request', 'receipt', 'request']);
    await expect(page).toHaveURL(/q=testa001/);
    // Paging across the full set: 30 events of one customer → 25 + 5, page 2 keeps the view and filters.
    await page.goto(`/studio/downloads?result=unverified&customer=${c.busy.id}&view=activity`);
    await expect(counts).toContainText('활동 30건');
    await expect(events).toHaveCount(25);
    await page.getByRole('navigation', { name: '활동 기록 페이지' }).getByRole('link', { name: '2' }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page).toHaveURL(/view=activity/);
    await expect(page).toHaveURL(/result=unverified/);
    await expect(events).toHaveCount(5);
    // Back to the attempt list keeps the filters.
    await page.getByRole('navigation', { name: '다운로드 기록 보기 방식' }).getByRole('link', { name: '시도 목록' }).click();
    await expect(page).not.toHaveURL(/view=activity/);
    await expect(page).toHaveURL(new RegExp(`customer=${c.busy.id}`));
    await expect(attempts.locator('tbody tr')).toHaveCount(25);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`/studio/downloads?customer=${c.kim.id}&view=activity`);
    await expect(events).toHaveCount(6);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.setViewportSize({ width: 1440, height: 900 });

    // 360 px: no page overflow; the long email wraps inside its cell.
    await page.setViewportSize({ width: 360, height: 800 });
    // The server's HTML is what React expects: a <details> inside a <p> once made it redraw these pages (error 418).
    // Leave the page that was open first: its own prefetches started before the recording and would be reported as errors.
    await page.goto('about:blank');
    const broken: string[] = [];
    await watchPageErrors(page, broken);
    for (const path of ['/studio', '/studio/orders', '/studio/products', '/studio/downloads?view=activity']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
    }
    await page.goto('/studio/downloads');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    const longEmail = page.locator(`[data-customer-row="${c.long.id}"]`).getByText(c.long.email);
    await expect(longEmail).toBeVisible();
    expect((await longEmail.boundingBox())!.width).toBeLessThanOrEqual(360);
    expect(broken).toEqual([]);

    // A database without migration 15: the list still loads (without identities) and the totals explain why.
    await page.setViewportSize({ width: 1440, height: 900 });
    await control({ downloadsMissing: true });
    await page.goto('/studio/downloads');
    await expect(page.getByText('데이터베이스 마이그레이션 15를 적용한 뒤 표시됩니다')).toBeVisible();
    await expect(page.locator('[data-download-attempts]')).toBeVisible();
    await page.goto('/studio/downloads?view=activity');
    await expect(page.getByText('활동 기록은 데이터베이스 마이그레이션 15를 적용한 뒤 표시됩니다.')).toBeVisible();
  } finally {
    await context.close();
    await control({ shop: 'reset', grant: null, resetMfa: true, downloadsMissing: false, downloadAttempts: [], downloadSaves: [] });
  }
});

test('REFUND-01: refund requests, review, approval, rejection and manual settlement — customer and Studio screens, separate approval and transfer, duplicates, 320–1440 px (local mock)', async ({ browser }) => {
  test.setTimeout(240_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const mockState = async () => (await fetch(`${mock}/__state`)).json();
  type Refund = { order_id: string; state: string; customer_note: string | null; rejection_reason: string | null; settlement: { amount_krw: number; evidence_ref: string } | null };
  const refundsOf = async (order: string) => ((await mockState()).shop.refunds as Refund[]).filter((row) => row.order_id === order);
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], storage: [], shop: 'reset' });
  await control({ shop: { seed: 'two', seedRefunds: true } });
  const seed = (await mockState()).shop.refundSeed as Record<'paid_open' | 'paid_received' | 'requested' | 'reviewing' | 'approved' | 'rejected' | 'completed', string>;
  try {
    // Customer (no operator grant): Studio refunds are refused; the library names each refund state.
    const customer = await browser.newContext({ baseURL: app, viewport: { width: 390, height: 844 } });
    const page = await customer.newPage();
    await page.goto('/login?next=%2Flibrary');
    await page.getByRole('button', { name: 'Google로 계속하기' }).click();
    await page.waitForURL(signedIn);
    await page.waitForLoadState('networkidle');
    expect((await page.goto('/studio/refunds'))?.status()).toBe(403);
    await page.goto('/library');
    for (const label of ['환불 요청 접수', '환불 검토 중', '환불 승인 · 송금 대기', '환불 완료', '입금 확인 · 환불 요청 거절']) await expect(page.locator('main')).toContainText(label);
    // Grouped rows (session 54): one fact per row; each time keeps its KST suffix; nothing overflows at 320 px.
    const refunded = page.locator(`[data-library-order="refunded"]`);
    await expect(refunded.locator('dt')).toHaveText(['주문번호', '파일 수신', '환불 완료']);
    await expect(refunded.locator('dd').nth(1)).toHaveText(/^1회 · \d{4}\. \d{1,2}\. \d{1,2}\. 오[전후]\s\d{1,2}:\d{2}\sKST$/);
    await expect(refunded.locator('dd').nth(2)).toHaveText(/^₩1,500 · \d{4}\. \d{1,2}\. \d{1,2}\. 오[전후]\s\d{1,2}:\d{2}\sKST$/);
    await expect(page.locator('[data-library-order="refund_requested"]').first().locator('dt')).toHaveText(['주문번호', '파일 수신', '환불 요청']);
    for (const width of [320, 390, 1024]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `library overflow at ${width}`).toBe(0);
      // A time is one unit: its last line box is never "KST" alone.
      const alone = await page.locator('[data-library-order] dd span').evaluateAll((spans) => spans.filter((span) => {
        const range = document.createRange(); range.selectNodeContents(span); const rects = [...range.getClientRects()];
        return /KST$/.test(span.textContent ?? '') && rects.length > 1 && rects.at(-1)!.width < 40;
      }).length);
      expect(alone, `KST alone at ${width}`).toBe(0);
    }
    await page.setViewportSize({ width: 390, height: 844 });

    // Before a verified receipt: change of mind allowed; failed or interrupted tries do not count. A confirmation is required.
    await page.goto(`/orders/${seed.paid_open}`);
    const form = page.locator('[data-refund-form]');
    await expect(form.getByLabel('사유').locator('option[value="change"]')).toHaveCount(1);
    await expect(form).toContainText('새 다운로드가 중지');
    await form.getByLabel(/설명/).fill('TEST ONLY 다른 호를 주문하려 했습니다.\n두 번째 줄');
    await form.getByRole('button', { name: '환불 요청하기' }).click();
    await expect(page).toHaveURL(`${app}/orders/${seed.paid_open}`); // the browser refused: the checkbox is required
    expect(await refundsOf(seed.paid_open)).toHaveLength(0);
    await form.getByRole('checkbox').check();
    await form.getByRole('button', { name: '환불 요청하기' }).click();
    await expect(page.getByRole('heading', { level: 2, name: '환불 요청 접수' })).toHaveCount(1); // named once (DEC-099)
    await expect(page.locator('[data-order-status]')).toHaveText('주문 상태: 환불 처리 중');
    await expect(page.locator('[data-refund-status="requested"]')).toContainText('새 다운로드는 중지됩니다');
    await expect(page.locator('[data-refund-status="requested"]')).toContainText('두 번째 줄');
    await expect(page.getByRole('heading', { name: '파일 받기' })).toHaveCount(0);
    await expect(page.locator('[data-refund-form]')).toHaveCount(0); // no second active request from the page
    expect((await refundsOf(seed.paid_open)).map((row) => [row.state, row.customer_note])).toEqual([['requested', 'TEST ONLY 다른 호를 주문하려 했습니다.\n두 번째 줄']]);

    // After a verified receipt: only the remedy reason remains (the server refuses change of mind as well).
    await page.goto(`/orders/${seed.paid_received}`);
    await expect(page.locator('[data-refund-form]').getByLabel('사유').locator('option')).toHaveText(['안내와 다르거나 정상 제공되지 않음']);
    await expect(page.locator('[data-refund-state="restricted"]')).toBeVisible();

    // Rejected: the customer-facing reason, and downloads are back. Completed: amount and KST transfer time, no downloads, history kept.
    await page.goto(`/orders/${seed.rejected}`);
    await expect(page.locator('[data-rejection-reason]')).toContainText('열리지 않는 기기를 알려 주시면');
    await expect(page.getByRole('heading', { name: '파일 받기' })).toBeVisible();
    await page.goto(`/orders/${seed.completed}`);
    await expect(page.getByRole('heading', { level: 2, name: '환불 완료' })).toHaveCount(1);
    await expect(page.locator('[data-order-status]')).toHaveText('주문 상태: 환불된 주문');
    await expect(page.locator('[data-refund-amount]')).toHaveText('₩1,500');
    await expect(page.locator('[data-refund-completed]')).toContainText('KST');
    await expect(page.getByRole('heading', { name: '파일 받기' })).toHaveCount(0);
    await expect(page.locator('[data-refund-form]')).toHaveCount(0);
    await expect(page.locator('main')).toContainText('구매 안내 동의');

    // Phones to desktop: no sideways scroll; the long diary title wraps; the colour name stays on one line; 16 px fields.
    for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of [`/orders/${seed.reviewing}`, `/orders/${seed.paid_received}`, '/library']) {
        await page.goto(path);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${path} ${width}`).toBe(0);
      }
      await page.goto(`/orders/${seed.paid_received}`);
      for (const field of [page.locator('#reason'), page.locator('#refund-note')]) {
        expect(await field.evaluate((el) => getComputedStyle(el).fontSize), `${width}`).toBe('16px');
      }
      await page.goto(`/orders/${seed.reviewing}`);
      const colour = page.locator('h1 span', { hasText: '더스티 블루' });
      await expect(colour).toHaveCSS('white-space', 'nowrap');
      expect(await colour.evaluate((el) => el.getClientRects().length), `colour on one line at ${width}`).toBe(1);
    }
    await customer.close();

    // Operator: list (open requests, oldest first), search, the order's refund panel, then each decision.
    const { context, page: studio } = await operatorPage(browser, app, '/studio/refunds');
    await studio.goto('/studio');
    await expect(studio.locator('[data-refund-metrics]')).toContainText('검토 대기');
    await expect(studio.locator('[data-refund-metrics]')).toContainText('승인 · 송금 대기');
    await studio.goto('/studio/refunds');
    const list = studio.locator('[data-refund-list]');
    await expect(list.locator('[data-refund-row]')).toHaveCount(4); // requested ×2, reviewing, approved
    await expect(list).toContainText('시도 ≠ 수신');
    // Receipt and attempt counts carry one unit each (owner screenshot: “0건회 · 시도 2건회”).
    await expect(list).not.toContainText('건회');
    await expect(list.locator('[data-refund-row]').first()).toContainText(/\d+회 · 시도 \d+회/);
    await studio.getByRole('searchbox', { name: '검색' }).fill('refund-preview-4');
    await studio.getByRole('button', { name: '적용' }).click();
    await expect(list.locator('[data-refund-row]')).toHaveCount(1);
    await expect(list).toContainText('더스티 블루');
    const open = studio.getByRole('link', { name: /^처리 중/ });
    const target = new URL((await open.getAttribute('href'))!, app).href;
    await open.click();
    await studio.waitForURL(target); // finish this navigation before the next goto (WebKit raced them)

    // Begin review → approve: approval is not a transfer; the customer sees “환불 승인 · 송금 대기”.
    await studio.goto(`/studio/orders/${seed.requested}`);
    const panel = studio.locator('#refund');
    await expect(panel).toContainText('파일 수신 확인');
    await expect(panel).toContainText('다운로드 시도');
    await panel.getByRole('button', { name: '검토 시작' }).click();
    await expect(studio.getByRole('status').filter({ hasText: '검토를 시작했습니다' })).toBeVisible();
    const approve = studio.locator('[data-refund-op="approve"]');
    await approve.getByLabel(/내부 메모/).fill('TEST ONLY 승인 메모');
    await approve.getByRole('checkbox').check();
    await approve.getByRole('button', { name: '환불 승인' }).click();
    await expect(studio.getByRole('status').filter({ hasText: '아직 송금 완료가 아닙니다' })).toBeVisible();
    await expect(studio.locator('[data-refund-op="reject"]')).toHaveCount(0); // approved requests cannot be rejected
    expect((await refundsOf(seed.requested))[0].state).toBe('approved');

    // Settlement: wrong amount and a future time are refused; then the exact amount with a reference completes it once.
    const kstNow = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 16);
    const complete = studio.locator('[data-refund-op="complete"]');
    await complete.getByLabel(/송금액/).fill('1,000');
    await complete.getByLabel(/송금 시각/).fill(kstNow);
    await complete.getByLabel(/송금 참조/).fill('TEST-TRANSFER-001');
    await complete.getByRole('checkbox').check();
    await complete.getByRole('button', { name: '송금 완료 기록' }).click();
    await expect(studio.locator('main').getByRole('alert')).toContainText('송금액이 환불할 금액');
    expect((await refundsOf(seed.requested))[0].state).toBe('approved');
    await complete.getByLabel(/송금액/).fill('1,500');
    await complete.getByLabel(/송금 시각/).fill(kstNow);
    await complete.getByLabel(/송금 참조/).fill('TEST-TRANSFER-001');
    await complete.getByRole('checkbox').check();
    await complete.getByRole('button', { name: '송금 완료 기록' }).click();
    await expect(studio.getByRole('status').filter({ hasText: '송금 완료를 기록했습니다' })).toBeVisible();
    await expect(studio.locator('[data-refund-op]:not([data-refund-op="note"])')).toHaveCount(0); // final: no decision reopens it (notes only)
    const settled = (await refundsOf(seed.requested))[0];
    expect([settled.state, settled.settlement?.amount_krw, settled.settlement?.evidence_ref]).toEqual(['completed', 1500, 'TEST-TRANSFER-001']);

    // Reject the reviewing diary request: the customer-facing reason is required and kept apart from the internal note.
    await studio.goto(`/studio/orders/${seed.reviewing}`);
    const reject = studio.locator('[data-refund-op="reject"]');
    await reject.getByLabel(/거절 사유/).fill('TEST ONLY 파일에서 문제를 찾지 못했습니다.');
    await reject.getByLabel(/내부 메모/).fill('TEST ONLY 내부 판단 근거');
    await reject.getByRole('checkbox').check();
    await reject.getByRole('button', { name: '요청 거절' }).click();
    await expect(studio.getByRole('status').filter({ hasText: '요청을 거절했습니다' })).toBeVisible();
    const order = ((await mockState()).shop.shopOrders as { id: string; status: string }[]).find((o) => o.id === seed.reviewing)!;
    expect(order.status).toBe('paid');
    await studio.goto('/studio/audit');
    for (const label of ['환불 검토 시작', '환불 승인 (송금 전)', '환불 송금 완료 기록', '환불 요청 거절']) await expect(studio.locator('main')).toContainText(label);

    // Studio at phone and tablet widths: cards, no sideways scroll, 16 px fields on phones.
    for (const width of [320, 360, 390, 768, 1024]) {
      await studio.setViewportSize({ width, height: 900 });
      for (const path of ['/studio/refunds?state=all', `/studio/orders/${seed.approved}`]) {
        await studio.goto(path);
        expect(await studio.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${path} ${width}`).toBe(0);
      }
      if (width <= 390) expect(await studio.locator('[data-refund-op="complete"] input[name="amount"]').evaluate((el) => getComputedStyle(el).fontSize)).toBe('16px');
    }
    await context.close();

    // The customer now sees the rejection reason (not the internal note) and can download again.
    const back = await browser.newContext({ baseURL: app });
    const again = await back.newPage();
    await again.goto(`/login?next=${encodeURIComponent(`/orders/${seed.reviewing}`)}`);
    await again.getByRole('button', { name: 'Google로 계속하기' }).click();
    await again.waitForURL(signedIn);
    await again.waitForLoadState('networkidle');
    await again.goto(`/orders/${seed.reviewing}`);
    await expect(again.locator('[data-rejection-reason]')).toHaveText('TEST ONLY 파일에서 문제를 찾지 못했습니다.');
    await expect(again.locator('main')).not.toContainText('내부 판단 근거');
    await expect(again.getByRole('heading', { name: '파일 받기' })).toBeVisible();
    await again.goto(`/orders/${seed.requested}`);
    await expect(again.locator('[data-refund-status="completed"]')).toContainText('₩1,500');
    await back.close();
  } finally {
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

test('STAT-LAYOUT-01: metric groups (payments, refunds, downloads, visitors) keep every figure on one line — four, two or one per row by group width, 320–1440 px (local mock)', async ({ browser }) => {
  test.setTimeout(180_000);
  const app = 'http://127.0.0.1:3277';
  const mock = 'http://127.0.0.1:54329';
  const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  // TEST ONLY large synthetic figures: ₩123,456,789 payments, ₩12,480,000 refunds, 1,248건 counts, 100% rates.
  await control({ shop: 'reset' });
  await control({
    metricsPatch: { payments: { amount_krw: 123_456_789, count: 1248 }, orders: { created: 1248, paid_rate: 1 }, downloads: { total: 1248, verified: 1248, success_rate: 1 } },
    umamiStats: { pageviews: 123_456_789, visitors: 12_480_000, visits: 1248, bounces: 40, totaltime: 9000 },
    shop: { refundMetricsPatch: { awaiting_review: 1248, approved_waiting: 1248, completed_count: 1248, completed_amount_krw: 12_480_000 } },
  });
  const { context, page } = await operatorPage(browser, app, '/studio');
  try {
    // Expected columns per viewport: one on phones; the sidebar appears from 901 px and narrows the group (625–748 px
    // at 901–1024), where two per row keep ₩374,700-sized figures whole; four from an 800 px group.
    const expected: Record<number, number> = { 320: 1, 360: 1, 375: 1, 390: 1, 400: 1, 430: 1, 480: 1, 481: 2, 600: 2, 768: 2, 820: 2, 900: 4, 960: 2, 1024: 2, 1100: 4, 1200: 4, 1280: 4, 1440: 4 };
    for (const path of ['/studio', '/studio/downloads', '/studio/analytics']) {
      for (const [width, columns] of Object.entries(expected)) {
        await page.setViewportSize({ width: Number(width), height: 900 });
        await page.goto(path);
        await page.waitForLoadState('networkidle');
        await expect(page.locator('[role="group"][data-c4]').first()).toBeVisible(); // streamed in, not the skeleton
        const m = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          groups: [...document.querySelectorAll('[role="group"][data-c4]')].filter((group) => group.getClientRects().length > 0).map((group) => ({
            // Columns as laid out: distinct left edges of the cards (computed grid-template-columns may stay unresolved).
            columns: new Set([...group.children].map((card) => Math.round(card.getBoundingClientRect().left))).size,
            right: group.getBoundingClientRect().right,
            values: [...group.querySelectorAll('[class*="statValue"]')].map((value) => {
              const range = document.createRange(); range.selectNodeContents(value);
              return { text: value.textContent, lines: new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size,
                clipped: value.scrollWidth > value.clientWidth + 1, right: value.getBoundingClientRect().right };
            }),
          })),
        }));
        const where = `${path} at ${width}px`;
        expect(m.overflow, where).toBe(0);
        expect(m.groups.length, where).toBeGreaterThan(0);
        for (const group of m.groups) {
          expect(group.columns, where).toBe(columns);
          for (const value of group.values) {
            expect(value.lines, `${where}: ${value.text}`).toBe(1);
            expect(value.clipped, `${where}: ${value.text}`).toBe(false);
            expect(value.right, `${where}: ${value.text}`).toBeLessThanOrEqual(group.right + 1);
          }
        }
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/studio');
    await expect(page.locator('[role="group"][aria-label="선택 기간 지표"]')).toContainText('₩123,456,789');
    await expect(page.locator('[role="group"][aria-label="환불 지표"]')).toContainText('₩12,480,000');
  } finally {
    await context.close();
    await control({ metricsPatch: null, umamiStats: null, shop: { refundMetricsPatch: null }, grant: null, resetMfa: true });
    await control({ shop: 'reset' });
  }
});

test('REFUND-02: the request form adapts its hint to the reason, works from the keyboard, and the refund cards read in Korean, English and Japanese without overflow (local demo)', async ({ page }) => {
  const words = {
    ko: { reason: '사유', note: /설명/, submit: '환불 요청하기', states: ['환불 요청 접수', '환불 검토 중', '환불 승인 · 송금 대기', '환불 완료', '환불 요청 거절'] },
    en: { reason: 'Reason', note: /Details/, submit: 'Request a refund', states: ['Refund requested', 'Refund under review', 'Refund approved, transfer pending', 'Refund complete', 'Refund request declined'] },
    ja: { reason: '理由', note: /詳細/, submit: '返金をリクエスト', states: ['返金リクエスト受付', '返金を確認中', '返金承認・送金待ち', '返金完了', '返金リクエスト不承認'] },
  } as const;
  for (const [lang, t] of Object.entries(words)) {
    await page.goto(`/demo/refunds?lang=${lang}`);
    for (const state of t.states) await expect(page.getByRole('heading', { level: 2, name: state, exact: true })).toHaveCount(1);
    if (lang !== 'ko') expect(await page.locator('[data-refund-form], [data-refund-status]').allInnerTexts().then((texts) => texts.join(' '))).not.toMatch(/[가-힣]/);
    const form = page.locator('[data-refund-form]');
    const note = form.getByLabel(t.note);
    const before = await note.getAttribute('placeholder');
    await form.getByLabel(t.reason, { exact: true }).selectOption('remedy');
    await expect(note).not.toHaveAttribute('placeholder', before!);
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${lang} ${width}`).toBe(0);
    }
    await form.getByLabel(t.reason, { exact: true }).focus();
    await pressTab(page);
    await expect(note).toBeFocused();
    await pressTab(page);
    await page.keyboard.press('Enter'); // opens “more details”
    await expect(form.locator('details')).toHaveAttribute('open', '');
    await pressTab(page);
    await page.keyboard.press('Space');
    await expect(form.getByRole('checkbox')).toBeChecked();
    await pressTab(page);
    await expect(form.getByRole('button', { name: t.submit })).toBeFocused();
  }
});
