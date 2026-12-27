// The creator portfolio (DEC-090): homepage, /apps/mellow, /projects, /about. 3279: Korean, English and Japanese shown
// for review against the mock. Playwright's own Chromium has no H.264 decoder: there the page must fall back to its
// photographs, and actual playback is checked where the browser can decode (PW_CHANNEL=chrome, or --browser=webkit).
import { expect, test, type Page } from '@playwright/test';

const app = 'http://127.0.0.1:3279';
const mock = 'http://127.0.0.1:54329';
const locales = ['ko', 'en', 'ja'] as const;
const prefix = { ko: '', en: '/en', ja: '/ja' };
const pages = ['/', '/apps/mellow', '/projects', '/about'];
const address = (locale: (typeof locales)[number], path: string) => `${app}${prefix[locale]}${path === '/' && locale !== 'ko' ? '' : path}`;
/** The App Store page of this app, in the visitor's storefront. */
const store = /^https:\/\/apps\.apple\.com\/(\w\w\/)?app\/(\S+\/)?id6851109478$/;
const decodes = (page: Page) => page.evaluate(() => document.createElement('video').canPlayType('video/mp4; codecs="avc1.640020"') !== '');
const act = (page: Page, name: string) => page.locator(`[data-lab] [data-step] [data-act="${name}"]`);
const clips = (page: Page) => page.locator('[data-clips] button');
const names = (page: Page) => clips(page).evaluateAll((list) => list.map((button) => button.getAttribute('aria-label')!));

test.beforeAll(async () => { await fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify({ shop: 'reset', locales: 'reset' }) }); });

for (const locale of locales) test(`PF-01 (${locale}): four pages at nine widths: nothing wider than the screen, every picture decodes, one App Store badge`, async ({ page }) => {
  test.setTimeout(120_000);
  const failed: string[] = [];
  page.on('response', (response) => { if (response.status() >= 400 && response.url().startsWith(app)) failed.push(`${response.status()} ${response.url()}`); });
  page.on('pageerror', (error) => { if (!/_rsc=.*access control checks/.test(error.message)) failed.push(error.message); });
  for (const path of pages) {
    await page.goto(address(locale, path));
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${path} ${width}`).toBe(0);
    }
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < height; y += 700) { await page.evaluate((top) => window.scrollTo(0, top), y); await page.waitForTimeout(40); }
      await expect.poll(() => page.evaluate(() => [...document.images].filter((img) => img.getClientRects().length && !(img.complete && img.naturalWidth > 0)).map((img) => img.src)), `${path} ${width}`).toEqual([]);
    }
    await expect(page.locator('main a[href*="apps.apple.com"] img')).toHaveCount(path === '/' || path === '/apps/mellow' ? 1 : 0);
    // No article is published: no Journal entry, section or address.
    await expect(page.locator('a[href*="journal"]')).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute('content', /noindex/);
    expect(await page.locator('h1').count()).toBe(1);
  }
  expect((await page.request.get(address(locale, '/journal'))).status()).toBe(404);
  expect(failed).toEqual([]);
});

test('PF-02: homepage: app screens by button and arrow key, photographs, the letter comparison', async ({ page }) => {
  await page.goto(app);
  const demo = page.locator('[data-home-demo]');
  const screen = demo.locator('[data-glass] img').last();
  const first = await screen.getAttribute('src');
  await demo.getByRole('button', { name: '자막', exact: true }).click();
  await expect(demo.getByRole('button', { name: '자막', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => screen.getAttribute('src')).not.toBe(first);
  await page.keyboard.press('ArrowRight');
  await expect(demo.getByRole('button', { name: '음악', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const slider = page.locator('[data-project="fumiune"]').getByRole('slider');
  const cut = () => page.locator('[data-project="fumiune"] [style*="--cut"]').evaluate((element) => (element as HTMLElement).style.getPropertyValue('--cut'));
  expect(await cut()).toBe('100%');
  await slider.focus();
  for (let press = 0; press < 5; press += 1) await page.keyboard.press('ArrowLeft');
  expect(await cut()).toBe('95%');
  // The typeface is shown as pictures only: no font file, no outlines.
  await expect(page.locator('[data-project="fumiune"] svg path')).toHaveCount(0);
  await expect(page.locator('[data-project="otf"]')).toContainText('개발 중');
});

test('PF-03: the three moments: nothing loads before play; nine seconds, pause, one alone; muted; photographs when video cannot play', async ({ page }) => {
  test.setTimeout(60_000);
  const media: string[] = [];
  page.on('request', (request) => { if (/\.mp4/.test(request.url())) media.push(request.url()); });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${app}/apps/mellow`);
  const reel = page.locator('[data-reel]'), play = reel.locator('[data-play]'), at = () => reel.evaluate((element) => parseFloat(element.style.getPropertyValue('--at') || '0'));
  await expect(reel).toHaveAttribute('data-ready', '');
  await page.waitForTimeout(600);
  expect(media).toEqual([]);
  await expect(page.locator('video[src], audio')).toHaveCount(0);
  await play.click();
  await expect(play).toHaveText('일시정지');
  await expect.poll(at, { timeout: 12_000 }).toBeGreaterThan(.08);
  if (await decodes(page)) {
    const film = reel.locator('video').first();
    expect(await film.evaluate((video: HTMLVideoElement) => [video.muted, video.playsInline, video.videoHeight > video.videoWidth, video.videoWidth >= 360, video.currentTime > 0])).toEqual([true, true, true, true, true]);
    await expect.poll(() => film.evaluate((video: HTMLVideoElement) => video.getVideoPlaybackQuality().totalVideoFrames)).toBeGreaterThan(5);
  } else await expect(reel.locator('[role="status"]')).toHaveText('영상을 불러오지 못해 사진으로 보여 드립니다.');
  await play.click();
  await expect(play).not.toHaveText('일시정지');
  const held = await at();
  await page.waitForTimeout(400);
  expect(await at()).toBe(held);
  await play.click();
  // It ends by itself, back at the beginning.
  await expect.poll(at, { timeout: 25_000 }).toBeGreaterThan(.7);
  await expect(play).toHaveText('세 순간 이어 보기', { timeout: 15_000 });
  // One alone: it plays its three seconds and stops.
  await reel.locator('[data-one]').nth(2).click();
  await expect.poll(at).toBeGreaterThan(.2);
  await expect(play).toHaveText('세 순간 이어 보기', { timeout: 8_000 });
  await expect(page.locator('audio')).toHaveCount(0);
});

test('PF-04: the demonstration: record, order, trim, caption, undo, preview, reset; no camera, nothing sent', async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => {
    const seen = ((window as unknown as { __asked: string[] }).__asked = []) as string[];
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => { seen.push('media'); return Promise.reject(new Error('no')); };
  });
  const sent: string[] = [];
  page.on('request', (request) => { if (request.method() !== 'GET') sent.push(`${request.method()} ${request.url()}`); });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${app}/apps/mellow`);
  await page.locator('[data-tab]').first().scrollIntoViewIfNeeded(); // it starts when it comes near
  await expect(page.locator('[data-lab]')).toHaveAttribute('data-ready', '');
  await expect(clips(page)).toHaveCount(3);
  const before = await names(page);
  // Record: one second, stopping by itself.
  await page.locator('[name="length"][value="1"]').check({ force: true });
  await act(page, 'record').click();
  await expect(act(page, 'record')).toHaveText('멈추기');
  await expect(clips(page)).toHaveCount(4, { timeout: 15_000 });
  await expect(act(page, 'record')).toHaveText('촬영 시작');
  // Order with buttons, from the keyboard.
  await clips(page).first().focus();
  await page.keyboard.press('Enter');
  await act(page, 'forward').focus();
  await page.keyboard.press('Enter');
  expect((await names(page))[1]).toContain(before[0].replace(/^\D*\d+\D*?[,:·. ]+/, '').slice(0, 3));
  await expect(clips(page).nth(1)).toHaveAttribute('aria-pressed', 'true');
  await act(page, 'undo').click();
  expect((await names(page)).slice(0, 3)).toEqual(before);
  // Trim and caption.
  await clips(page).first().click();
  await page.locator('[data-in="end"]').fill('2');
  await expect(page.locator('[data-result]')).toContainText('9.0');
  await page.locator('[data-words]').fill('<b>바다 옆 정류장</b>');
  await expect(page.locator('[data-caption]')).toHaveText('<b>바다 옆 정류장</b>');
  await expect(page.locator('[data-caption] b')).toHaveCount(0);
  await act(page, 'remove').click();
  await expect(clips(page)).toHaveCount(3);
  await act(page, 'undo').click();
  await expect(clips(page)).toHaveCount(4);
  // Preview runs and stops when it leaves the screen or the button is pressed.
  await act(page, 'play').click();
  await expect.poll(async () => Number(await page.locator('[data-in="seek"]').inputValue()), { timeout: 15_000 }).toBeGreaterThan(.3);
  await act(page, 'play').click();
  await expect(act(page, 'play')).toHaveText('재생');
  await page.locator('[data-lab] [data-act="reset"]').click();
  expect(await names(page)).toEqual(before);
  await expect(page.locator('audio')).toHaveCount(0);
  expect(await page.locator('video').evaluateAll((list) => list.every((video) => (video as HTMLVideoElement).muted))).toBe(true);
  expect(await page.evaluate(() => (window as unknown as { __asked: string[] }).__asked)).toEqual([]);
  expect(sent).toEqual([]);
});

test('PF-05: phones: one step at a time with the tabs; the screen stays in view beside its controls', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await context.newPage();
  await page.goto(`${app}/apps/mellow`);
  await page.locator('[data-tab]').first().scrollIntoViewIfNeeded(); // it starts when it comes near
  await expect(page.locator('[data-lab]')).toHaveAttribute('data-ready', '');
  const steps = page.locator('[data-step]');
  for (const n of [1, 2, 3, 4, 5, 0]) {
    await page.locator('[data-tab]').nth(n).tap();
    await expect(page.locator('[data-tab]').nth(n)).toHaveAttribute('aria-current', 'step');
    expect(await steps.evaluateAll((list) => list.filter((step) => step.querySelector('h3')!.getClientRects().length).map((step) => (step as HTMLElement).dataset.step))).toEqual([String(n)]);
    await expect(page.locator('[data-device]')).toBeInViewport();
  }
  await context.close();
});

test('PF-06: complete without scripts and calm with reduced motion', async ({ browser }) => {
  const plain = await browser.newContext({ javaScriptEnabled: false });
  const page = await plain.newPage();
  await page.goto(`${app}/apps/mellow`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mellow');
  await expect(page.locator('[data-step] h3')).toHaveCount(6);
  for (const step of await page.locator('[data-step] h3').all()) await expect(step).toBeVisible();
  await page.goto(app);
  await expect(page.locator('main').getByRole('link', { name: 'Mellow 자세히 보기' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: '주 메뉴' }).getByRole('link', { name: '프로젝트' })).toBeVisible();
  await plain.close();
  const calm = await browser.newContext({ reducedMotion: 'reduce' });
  const quiet = await calm.newPage();
  for (const path of ['/', '/apps/mellow']) {
    await quiet.goto(`${app}${path}`);
    await quiet.waitForTimeout(500);
    expect(await quiet.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length), path).toBe(0);
  }
  await calm.close();
});

test('PF-07: links and files: the App Store address, the QR code, unfinished legal pages unlinked, partial video requests', async ({ page, request }) => {
  await page.goto(`${app}/apps/mellow`);
  const hrefs = await page.locator('main a[href*="apps.apple.com"]').evaluateAll((links) => links.map((link) => link.getAttribute('href')!));
  expect(hrefs.length).toBeGreaterThanOrEqual(3);
  for (const href of hrefs) expect(href).toMatch(store);
  await expect(page.locator('figure img[src*="qr"]')).toBeVisible();
  // Policies are linked where their drafts may be read (local, Preview); production is covered by tests/policies.test.ts.
  await expect(page.locator('footer a', { hasText: /이용약관|개인정보|환불|라이선스/ })).toHaveCount(4);
  await expect(page.locator('footer')).not.toContainText('준비 중)');
  const html = await (await request.get(`${app}/apps/mellow`)).text();
  const file = /\/portfolio\/scene-kamakura-540\.[0-9a-f]{8}\.mp4/.exec(html)![0];
  const part = await request.get(`${app}${file}`, { headers: { Range: 'bytes=0-1023' } });
  expect([part.status(), part.headers()['content-type'], part.headers()['content-length']]).toEqual([206, 'video/mp4', '1024']);
  expect(part.headers()['cache-control']).toContain('immutable');
});

test('PF-08: four projects two by two: the timeline, the aquarium and the controls answer by mouse and keyboard', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(app);
  const cards = page.locator('[data-project]');
  expect(await cards.evaluateAll((list) => list.map((card) => card.getAttribute('data-project')))).toEqual(['otf', 'fumiune', 'eohang', 'uinela']);
  const boxes = await cards.evaluateAll((list) => list.map((card) => { const { x, y, width } = card.getBoundingClientRect(); return [x, y, width].map(Math.round); }));
  expect(boxes[0][1]).toBe(boxes[1][1]); expect(boxes[2][1]).toBe(boxes[3][1]); expect(boxes[0][0]).toBe(boxes[2][0]);
  expect(new Set(boxes.map(([, , width]) => width)).size).toBe(1);
  const playhead = page.locator('[data-project="otf"]').getByRole('slider');
  await playhead.focus(); await page.keyboard.press('ArrowRight');
  await expect(playhead).toHaveValue('23');
  // Reduced motion: still water until someone feeds the fish or presses “움직이기”.
  const tank = page.locator('[data-project="eohang"]'), canvas = tank.locator('canvas');
  await tank.scrollIntoViewIfNeeded();
  const picture = () => canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
  await expect(tank.getByRole('button', { name: '움직이기' })).toBeVisible();
  const still = await picture();
  await page.waitForTimeout(400);
  expect(await picture()).toBe(still);
  await tank.getByRole('button', { name: '어항에 먹이 주기' }).focus(); await page.keyboard.press('Enter');
  await expect(tank.getByRole('button', { name: '멈추기' })).toBeVisible();
  await expect.poll(picture).not.toBe(still);
  await tank.getByRole('button', { name: '멈추기' }).click();
  await expect(tank.getByRole('button', { name: '움직이기' })).toBeVisible();
  await expect(tank).toContainText('기획 중');
  const kit = page.locator('[data-kit]'), code = kit.locator('code');
  // The card stays centred in its picture at every width, whatever the code line holds.
  for (const width of [320, 600, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const [left, right] = await kit.evaluate((element) => { const a = element.getBoundingClientRect(), b = element.parentElement!.getBoundingClientRect(); return [a.left - b.left, b.right - a.right]; });
    expect(Math.abs(left - right), String(width)).toBeLessThan(1.5);
  }
  await kit.getByRole('switch', { name: '알림' }).click();
  await expect(code).toHaveText('<Toggle label="알림" isOn={false} />');
  await kit.getByRole('radio', { name: 'React' }).focus(); await page.keyboard.press('ArrowRight');
  await expect(kit).toHaveAttribute('data-look', 'SwiftUI');
  await kit.getByRole('slider', { name: '음량' }).fill('30');
  await expect(code).toHaveText('Slider(value: $volume) // 0.3');
  await kit.getByRole('button', { name: '다크 모드' }).click();
  await expect(kit).toHaveAttribute('data-dark', 'true');
  await kit.getByRole('button', { name: '저장' }).click();
  await expect(kit.getByRole('button', { name: '저장됨' })).toBeVisible();
});

test('PF-09: About: the journey opens one stop at a time from the keyboard; no résumé contact details; the finished film is shown', async ({ page }) => {
  await page.goto(`${app}/about`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hi, I’m Chris.');
  const stops = page.locator('main details');
  await expect(stops).toHaveCount(8);
  await stops.nth(3).locator('summary').focus(); await page.keyboard.press('Enter');
  await expect(stops.nth(3)).toHaveAttribute('open', '');
  await expect(stops.nth(7)).not.toHaveAttribute('open', '');
  await expect(page.locator('main')).not.toContainText(/010-|\+82|gmail/);
  await page.goto(`${app}/projects`);
  await expect(page.locator('[data-project]').first()).toHaveAttribute('data-project', 'mellow');
  await expect(page.locator('[data-project]')).toHaveCount(5);
  await page.goto(`${app}/apps/mellow`);
  // The finished film (local review): one file for three places, visible, stopped until asked for.
  await expect(page.locator('#made')).toBeVisible();
  await expect(page.locator('main')).toContainText('4 clips. 20 seconds. One memory.');
  await expect(page.locator('[data-film] video')).toHaveCSS('opacity', '1');
  await page.goto(app);
  await page.locator('[data-home-demo]').getByRole('button', { name: '완성', exact: true }).click();
  await expect(page.locator('[data-home-demo] video')).toHaveCSS('opacity', '1');
  await page.goto(`${app}/about`);
  await expect(page.locator('main video[src*="mellow-film-540"]')).toHaveCSS('opacity', '1');
  for (const path of ['/', '/about', '/projects', '/apps/mellow', '/en', '/en/about', '/en/apps/mellow']) {
    const html = await (await page.request.get(app + path)).text();
    expect(html, path).not.toMatch(/journey-(540|poster)/);
  }
  expect((await page.request.get(`${app}/portfolio/journey-540.37682f14.mp4`)).status()).toBe(404);
  for (const name of ['kasukabe-day-640.84b55fd5.avif', 'kasukabe-friends-640.f9c511d5.webp']) expect((await page.request.get(`${app}/portfolio/${name}`)).status()).toBe(404);
});
