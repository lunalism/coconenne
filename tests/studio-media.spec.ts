// Studio → 미디어: the same file found again, videos before they are sent, amounts, filters and the way back. Synthetic files against the local mock.
import { expect, test, type Browser, type Page } from './support/browser-test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { totp } from './support/totp.mjs';

const app = 'http://127.0.0.1:3282', mock = 'http://127.0.0.1:54329', film = readFileSync(join(process.cwd(), 'public/portfolio/scene-surf-360.af356d34.mp4'));
const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
/** The same film with nothing added to the picture or the sound: a box players skip. */
const padded = (bytes: number, mark = 0) => { const box = Buffer.alloc(bytes, mark); box.writeUInt32BE(bytes, 0); box.write('free', 4); return Buffer.concat([film, box]); };
const mp4 = (name: string, buffer: Buffer) => ({ name, mimeType: 'video/mp4', buffer });

test.beforeEach(async () => { await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], authorize: [], shop: 'reset', compliance: 'reset', locales: 'reset', expireSessions: true, sales: 'reset', content: 'reset' }); await control({ content: 'empty' }); });
test.afterAll(async () => { await control({ shop: 'reset', compliance: 'reset', locales: 'reset', consent: false, grant: null, resetMfa: true, expireSessions: true, sales: 'reset', content: 'reset' }); });

async function operator(browser: Browser) {
  await control({ grant: { enroll_until: new Date(Date.now() + 30 * 60_000).toISOString(), revoked: false } });
  const context = await browser.newContext({ baseURL: app, viewport: { width: 1280, height: 900 } }), page = await context.newPage();
  await page.goto('/login?next=%2Fstudio'); await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await page.waitForURL((url) => url.origin === app && !url.pathname.startsWith('/auth/')); await page.waitForLoadState('networkidle');
  await page.getByLabel('인증 앱 이름').fill('media test'); await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp((await page.getByTestId('totp-secret').innerText()).trim())); await page.getByRole('button', { name: '등록 확인' }).click();
  await expect(page).toHaveURL(`${app}/studio`); await page.goto('/studio/media'); await expect(page.locator('[data-media-list]')).toBeVisible(); await page.waitForTimeout(400);
  return { context, page };
}
const picture = async (page: Page, colour: string, width = 1200) => Buffer.from(await page.evaluate(([fill, w]) => { const canvas = document.createElement('canvas'); canvas.width = Number(w); canvas.height = 900; const pen = canvas.getContext('2d')!; pen.fillStyle = String(fill); pen.fillRect(0, 0, Number(w), 900); return canvas.toDataURL('image/png').split(',')[1]; }, [colour, width]), 'base64');
const choose = (page: Page, file: { name: string; mimeType: string; buffer: Buffer }) => page.locator('[data-media-upload] input[type=file]').first().setInputFiles(file), send = (page: Page) => page.locator('[data-media-upload]').first().getByRole('button', { name: '올리기', exact: true }).click();
const rows = (page: Page) => page.locator('[data-media]');

test('MEDIA-01: the same picture under another name is found and can be used again; the same name with another content is a new file', async ({ browser }) => {
  const { context, page } = await operator(browser), grey = await picture(page, '#789');
  await choose(page, { name: 'one.png', mimeType: 'image/png', buffer: grey }); await page.locator('[data-media-upload]').getByLabel('한국어 대체 텍스트').fill('처음 설명'); await send(page); await expect(rows(page)).toHaveCount(1);
  const first = await rows(page).getAttribute('data-media');
  await choose(page, { name: 'two.png', mimeType: 'image/png', buffer: grey }); await send(page); const same = page.locator('[data-media-same]'); await expect(same).toHaveAttribute('data-media-same', first!); await expect(same).toContainText('내용이 똑같은 파일'); await expect(rows(page)).toHaveCount(1);
  await same.getByRole('button', { name: '기존 파일 보기' }).click(); await expect(page.locator(`[data-media="${first}"] [data-media-panel]`)).toBeVisible(); await expect(page.locator('[data-media-panel]').getByLabel('한국어 대체 텍스트')).toHaveValue('처음 설명');
  // Its own title and its own words: a second file, when the operator says so.
  await choose(page, { name: 'two.png', mimeType: 'image/png', buffer: grey }); await page.locator('[data-media-upload]').getByLabel('한국어 대체 텍스트').fill('다른 설명'); await send(page); await page.getByRole('button', { name: '그래도 새로 올리기' }).click(); await expect(same).toHaveCount(0);
  await page.getByLabel('찾기', { exact: true }).fill(''); await expect(rows(page)).toHaveCount(2);
  await choose(page, { name: 'one.png', mimeType: 'image/png', buffer: await picture(page, '#a52') }); await send(page); await expect(rows(page)).toHaveCount(3); await expect(same).toHaveCount(0);
  // In an editor the file that is there is chosen, and nothing is sent.
  await page.goto('/studio/projects/fumiune'); const field = page.locator('[data-field="shared.cover_media"]'); await field.getByRole('button', { name: '파일 고르기' }).click(); await choose(page, { name: 'three.png', mimeType: 'image/png', buffer: grey }); await field.getByRole('button', { name: '올리기', exact: true }).click(); await field.getByRole('button', { name: '기존 파일 쓰기' }).click(); await expect(field.locator('li img')).toHaveCount(1);
  await page.goto('/studio/media'); await expect(rows(page)).toHaveCount(3); await context.close();
});

test('MEDIA-02: a video tells its weight, its length and what it sends before it goes; it is found again, kept closed when put away, and loads nothing by itself', async ({ browser, page: visitor }) => {
  test.setTimeout(90_000);
  const { context, page } = await operator(browser), upload = page.locator('[data-media-upload]');
  await choose(page, mp4('heavy.mp4', padded(6 * 1024 * 1024))); await expect(upload.locator('[data-media-chosen]')).toContainText('3초'); await expect(upload.locator('[data-media-weight]')).toContainText('권장 용량 5MB를 넘습니다'); await expect(upload.locator('[data-media-weight]')).toContainText(/약 6\.0\dGB|약 5\.9\dGB|약 6\.\d\dGB/);
  await choose(page, mp4('huge.mp4', padded(20 * 1024 * 1024))); await expect(upload.getByRole('alert')).toContainText('20MB까지');
  await choose(page, mp4('surf.mp4', film)); await expect(upload.locator('[data-media-chosen]')).toContainText('3초'); await expect(upload.locator('[data-media-weight]')).not.toContainText('권장'); await send(page); await expect(rows(page)).toHaveCount(1);
  await choose(page, mp4('renamed.mp4', film)); await send(page); await expect(page.locator('[data-media-same]')).toContainText('surf.mp4'); await page.locator('[data-media-same]').getByRole('button', { name: '취소' }).click();
  const id = (await rows(page).getAttribute('data-media'))!, asked: string[] = []; page.on('request', (one) => { if (one.url().includes(`/api/media/${id}`)) asked.push(one.url()); });
  await page.locator('[data-media-row]').click(); await page.waitForTimeout(400); expect(asked, 'nothing is loaded before it is asked for').toEqual([]); await page.getByRole('button', { name: /영상 열기/ }).click(); await expect(page.locator('[data-media-panel]')).toContainText('재생 시간 3초'); expect(await page.locator('[data-media-panel] video').evaluate((one: HTMLVideoElement) => one.paused && !one.autoplay)).toBe(true);
  // A project with a picture: the picture stands in, and the film waits for the visitor.
  const grey = await picture(page, '#567'); await choose(page, { name: 'poster.png', mimeType: 'image/png', buffer: grey }); await send(page); await expect(rows(page)).toHaveCount(2);
  for (const key of ['fumiune', 'otf']) { await page.goto(`/studio/projects/${key}`); const field = page.locator('[data-field="shared.video_media"]'); await field.getByRole('button', { name: '파일 고르기' }).click(); await field.getByRole('button', { name: /surf\.mp4/ }).click(); if (key === 'otf') { const cover = page.locator('[data-field="shared.cover_media"]'); await cover.getByRole('button', { name: '파일 고르기' }).click(); await cover.getByRole('button', { name: /poster\.png/ }).click(); } await page.locator('[data-field="shared.page_on"] input').check(); await page.getByRole('button', { name: '초안 저장' }).click(); await expect(page.locator('[data-save-state="saved"]')).toBeVisible(); }
  await page.goto(`/studio/media?open=${id}`); await expect(page.locator('[data-media-uses] li')).toHaveCount(2); await expect(page.locator(`[data-media="${id}"]`).getByRole('button', { name: '보관' })).toBeDisabled(); await expect(page.locator(`[data-media="${id}"]`)).toHaveAttribute('data-media-state', 'draft');
  expect((await visitor.request.get(`${app}/api/media/${id}/original`)).status()).toBe(404);
  // Of the two, this one has a page of its own made from these texts.
  {
    await page.goto('/studio/projects/otf'); await page.getByRole('button', { name: '공개하기…' }).click(); await page.locator('[data-publish-panel]').getByRole('button', { name: '지금 공개' }).click(); await expect(page.locator('[data-content-check]')).toHaveAttribute('data-content-check', 'current', { timeout: 15000 });
    await visitor.goto(`${app}/projects/on-the-frame`); const shown = visitor.locator('[data-project-page] video'); await expect(shown).toHaveAttribute('preload', 'none'); await expect(shown).not.toHaveAttribute('autoplay', /.*/); await expect(shown).toHaveAttribute('poster', /\/api\/media\/.+\/960$/); await expect(shown).toHaveAttribute('src', `/api/media/${id}/original`);
  }
  expect((await visitor.request.get(`${app}/api/media/${id}/original`, { headers: { Range: 'bytes=0-99' } })).status()).toBe(206);
  await page.goto('/studio/media'); await expect(page.locator(`[data-media="${id}"]`)).toHaveAttribute('data-media-state', 'public'); await page.waitForTimeout(400);
  await choose(page, mp4('spare.mp4', padded(1000))); await send(page); await expect(rows(page)).toHaveCount(3); const spare = page.locator('[data-media]', { hasText: 'spare.mp4' }), away = (await spare.getAttribute('data-media'))!; await spare.getByRole('button', { name: '보관' }).click(); await expect(rows(page)).toHaveCount(2);
  for (const headers of [{}, { Range: 'bytes=0-99' }] as Record<string, string>[]) expect((await visitor.request.get(`${app}/api/media/${away}/original`, { headers })).status(), 'put away: closed to visitors').toBe(404);
  await page.getByLabel('사용 상태').selectOption('archived'); await expect(rows(page)).toHaveCount(1); await page.getByRole('button', { name: '다시 쓰기' }).click(); await expect(rows(page)).toHaveCount(0); await page.getByLabel('사용 상태').selectOption('unused'); await expect(rows(page)).toHaveCount(1);
  await context.close();
});

test('MEDIA-03: nothing times anything is 0B; filters, order and the open file come back from an editor; a storage that does not answer is called unknown', async ({ browser }) => {
  const { context, page } = await operator(browser);
  for (const [name, width] of [['b.png', 1200], ['a.png', 2000], ['c.png', 700]] as const) { await choose(page, { name, mimeType: 'image/png', buffer: await picture(page, '#345', width) }); await send(page); await expect(page.locator('[data-media]', { hasText: name })).toBeVisible(); }
  await page.goto('/studio/projects/fumiune'); const field = page.locator('[data-field="shared.cover_media"]'); await field.getByRole('button', { name: '파일 고르기' }).click(); await field.getByRole('button', { name: /a\.png/ }).click(); await page.getByRole('button', { name: '초안 저장' }).click(); await expect(page.locator('[data-save-state="saved"]')).toBeVisible();
  await page.goto('/studio/media'); await page.waitForTimeout(400); const names = () => page.locator('[data-media-row] b').allInnerTexts();
  await page.getByLabel('정렬').selectOption('name'); expect(await names()).toEqual(['a.png', 'b.png', 'c.png']); await page.getByLabel('정렬').selectOption('big'); const big = await names(); await page.getByLabel('정렬').selectOption('small'); expect(await names()).toEqual([...big].reverse()); await page.getByLabel('정렬').selectOption('old'); expect(await names()).toEqual(['b.png', 'a.png', 'c.png']);
  await page.locator('[data-media-row]').nth(1).click(); await page.getByLabel('한 달 조회·재생 수').fill('0'); await expect(page.locator('[data-media-traffic]')).toHaveText('0B'); await page.getByLabel('한 달 조회·재생 수').fill('9999999'); await expect(page.locator('[data-media-traffic]')).toContainText('GB');
  await page.getByLabel('사용 상태').selectOption('draft'); await page.getByLabel('찾기', { exact: true }).fill('fumiune'); await expect(page.locator('[data-media-count]')).toHaveText('1'); await page.locator('[data-media-row]').click(); await page.locator('[data-media-uses] a').click(); await page.waitForURL('**/studio/projects/fumiune'); await page.goBack();
  await expect(page.locator('[data-media-panel]')).toBeVisible(); await expect(page.getByLabel('찾기', { exact: true })).toHaveValue('fumiune'); await expect(page.getByLabel('사용 상태')).toHaveValue('draft'); await expect(page.getByLabel('정렬')).toHaveValue('old');
  await page.getByRole('button', { name: '실제 용량 확인' }).click(); await expect(page.locator('[data-media-room]').getByRole('alert')).toContainText('확인하지 못했습니다'); await expect(page.locator('[data-room-whole]')).toHaveText('미확인'); await page.getByLabel('저장 한도 (GB)').fill('1'); await expect(page.locator('[data-room-rate]')).toHaveText('미확인');
  for (const width of [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 }); await page.waitForTimeout(80);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), String(width)).toBeLessThanOrEqual(0);
    expect(await page.locator('main').evaluate((box) => [...box.querySelectorAll('*')].filter((one) => [...one.childNodes].some((node) => node.nodeType === 3 && node.textContent!.trim()) && one.getClientRects().length && parseFloat(getComputedStyle(one).fontSize) < 12).map((one) => one.textContent)), String(width)).toEqual([]);
    if (width <= 430) expect(await page.locator('[data-media-list], [data-media-room]').evaluateAll((all) => all.flatMap((box) => [...box.querySelectorAll('button, input, select')]).filter((one) => one.getClientRects().length && one.getBoundingClientRect().height < 43.5).map((one) => one.textContent)), String(width)).toEqual([]);
    if (process.env.COCONENNE_SHOTS && [390, 1280].includes(width)) await page.screenshot({ path: `${process.env.COCONENNE_SHOTS}/media-${width}.png`, fullPage: true });
  }
  await context.close();
});

test('MEDIA-04: a built-in workbook with a video in three languages: its cover stands in until a picture is chosen, nothing is loaded before it is played, and without one the page is as it was', async ({ browser, page: visitor }) => {
  test.setTimeout(90_000);
  await control({ locales: { en: true, ja: true } });
  const { context, page } = await operator(browser), path = '/books/bimoji-monthly-01', plain = async () => (await (await visitor.request.get(app + path)).text()).match(/<main[\s\S]*<\/main>/)![0].replace(/data-content-mark="[^"]*"/, ''), before = await plain();
  await choose(page, mp4('book.mp4', film)); await send(page); await expect(rows(page)).toHaveCount(1); await choose(page, { name: 'still.png', mimeType: 'image/png', buffer: await picture(page, '#678') }); await send(page); await expect(rows(page)).toHaveCount(2);
  const pick = async (key: string, name: RegExp) => { const field = page.locator(`[data-field="shared.${key}"]`); await field.getByRole('button', { name: '파일 고르기' }).click(); await field.getByRole('button', { name }).click(); };
  const publish = async () => { await page.getByRole('button', { name: '공개하기…' }).click(); await page.locator('[data-publish-panel]').getByRole('button', { name: '지금 공개' }).click(); await expect(page.locator('[data-content-check]')).toHaveAttribute('data-content-check', 'current', { timeout: 15000 }); };
  const asked: string[] = []; visitor.on('request', (one) => { if (/\/api\/media\/[^/]+\/original/.test(one.url())) asked.push(one.url()); });
  await page.goto('/studio/texts/product/bimoji-monthly-01'); await pick('video_media', /book\.mp4/); await publish();
  const video = visitor.locator('[data-product-video] video');
  for (const [prefix, head] of [['', '영상으로 보기'], ['/en', 'Watch the video'], ['/ja', '動画で見る']]) { await visitor.goto(app + prefix + path); await expect(visitor.locator('[data-product-video] h2')).toHaveText(head); await expect(video).toHaveAttribute('preload', 'none'); await expect(video).not.toHaveAttribute('autoplay', /.*/); await expect(video).toHaveAttribute('aria-label', /.+/); }
  for (const width of [320, 390, 768, 1280]) { await visitor.setViewportSize({ width, height: 844 }); await video.scrollIntoViewIfNeeded(); expect(await visitor.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), String(width)).toBeLessThanOrEqual(0); const box = (await video.boundingBox())!; expect(box.height, String(width)).toBeGreaterThan(44); expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(width); if (process.env.COCONENNE_SHOTS && width !== 768) await visitor.screenshot({ path: `${process.env.COCONENNE_SHOTS}/product-video-${width}.png` }); }
  await visitor.waitForTimeout(300); expect(asked, 'nothing of the video is loaded').toEqual([]);
  await page.reload(); await expect(page.locator('[data-content-editor] fieldset').first()).toBeEnabled(); await pick('video_poster_media', /still\.png/); await publish(); await visitor.goto(app + path); await expect(video).toHaveAttribute('poster', /\/api\/media\/.+\/960$/);
  const still = (await video.boundingBox())!; await video.evaluate((one: HTMLVideoElement) => { one.muted = true; return one.play(); }); await expect.poll(() => video.evaluate((one: HTMLVideoElement) => one.currentTime)).toBeGreaterThan(0.2); const playing = (await video.boundingBox())!; expect([Math.round(playing.width), Math.round(playing.height)], 'nothing moves when it begins').toEqual([Math.round(still.width), Math.round(still.height)]);
  await page.reload(); await expect(page.locator('[data-content-editor] fieldset').first()).toBeEnabled(); for (const key of ['video_media', 'video_poster_media']) await page.locator(`[data-field="shared.${key}"]`).getByRole('button', { name: '빼기' }).click(); await publish(); expect(await plain()).toBe(before);
  await context.close();
});
