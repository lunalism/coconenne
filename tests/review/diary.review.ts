// TEST ONLY: review captures of the diary editions (DEC-073, DEC-074): /diaries with all 55 SKUs published (11 products),
// the 1-year filter, a colour filter, product pages, the homepage, the card covers with their aqua preview and the
// Studio bulk buttons. Run: REVIEW_SET=diary-editions pnpm exec playwright test -c playwright.review.config.ts diary
// Realistic synthetic data: “하루를 모으는 다이어리 …” titles and the approved prices. Covers: each SKU's own cover from
// the owner's cover folder (DIARY_COVER_DIR, default ~/Documents/다이어리/상품표지), read-only, matched by its
// 상품등록_manifest.csv metadata (duration, date format, record period, colour) and checked against manifest.csv's
// SHA-256, then uploaded to the local mock only. Nothing is copied into the repository; a missing or mismatched
// cover fails the run instead of being replaced by another product's cover.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { noticeTemplates } from '../../lib/commerce/notice-templates';
import { keepTogether } from '../../lib/korean-wrap';
import { approved, editions, titleOf, type Edition } from './fixtures';
import { control, mock, noOverflow, operatorPage, shot, shotsRoot } from './support';

const coverDir = process.env.DIARY_COVER_DIR ?? join(homedir(), 'Documents', '다이어리', '상품표지');
/** Minimal CSV reader (quoted fields with commas and line breaks). */
function csv(path: string): Record<string, string>[] {
  const text = readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; } else if (ch === '"') quoted = false; else cell += ch; continue; }
    if (ch === '"') quoted = true; else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i += 1; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((c) => c !== ''));
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
/** The exact cover file for one SKU, or an error naming what is missing. */
function coverFor(e: Edition, register: Record<string, string>[], hashes: Map<string, string>): { file: string; bytes: Buffer } {
  const hits = register.filter((r) => Number(r.duration_months) === e.months && (r.dated === 'dated') === e.dated && r.colour === e.colour
    && (e.dated ? Number(r.year_from) === e.from && Number(r.year_to) === e.to && r.month_from === '1' && r.month_to === '12' : r.year_from === '' && r.year_to === ''));
  if (hits.length !== 1) throw new Error(`cover for ${e.name}: ${hits.length} manifest rows`);
  const file = hits[0].cover_file;
  if (file !== `${e.name}.jpg`) throw new Error(`cover for ${e.name}: manifest names ${file}`);
  const path = join(coverDir, file);
  if (!existsSync(path)) throw new Error(`cover missing: ${path}`);
  const bytes = readFileSync(path);
  const sha = createHash('sha256').update(bytes).digest('hex');
  if (sha !== hashes.get(file)) throw new Error(`cover ${file}: SHA-256 ${sha} differs from manifest.csv`);
  return { file, bytes };
}

// Display order as registered: 1–5 years dated, 1–5 years undated, six months.
const all = editions();
const idOf = (i: number) => `5e5e5e5e-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;
const product = (e: Edition, i: number) => ({
  id: idOf(i), slug: `diary-${String(i + 1).padStart(6, '0')}`, title: titleOf(e),
  description: `하루를 모으는 디지털 다이어리 PDF입니다. (TEST ONLY 합성 소개)`, cover_path: `products/${idOf(i)}/${e.name}.jpg`, sort_order: 1000 + i, status: 'published',
  price_krw: approved[e.months], category: 'diary', duration_months: e.months, dated: e.dated, year_from: e.from ?? null, month_from: e.dated ? 1 : null,
  year_to: e.to ?? null, month_to: e.dated ? 12 : null, colour: e.colour, issue_year: null, issue_month: null, series: 'coconenne-diary', verified: true,
  asset: { id: `6f6f6f6f-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, object_path: `test/${e.name}.pdf`, byte_length: 1000, sha256: 'a'.repeat(64) },
});
const slug = (months: number, dated: boolean, colour: string) => `diary-${String(all.findIndex((e) => e.months === months && e.dated === dated && e.colour === colour) + 1).padStart(6, '0')}`;

async function both(page: Page, path: string, name: string) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(path);
  await shot(page, name, { full: true });
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(path);
  await noOverflow(page);
  await shot(page, `${name}-360`, { full: true });
  await page.setViewportSize({ width: 1440, height: 900 });
}

/** Each SKU's own cover, uploaded to the local mock's public cover bucket (signed upload, as Studio does). */
async function uploadCovers() {
  const register = csv(join(coverDir, '상품등록_manifest.csv'));
  const hashes = new Map(csv(join(coverDir, 'manifest.csv')).map((r) => [r.cover_file, r.cover_sha256]));
  const matched: string[] = [];
  for (const [i, e] of all.entries()) {
    const { file, bytes } = coverFor(e, register, hashes);
    const key = `products/${idOf(i)}/${e.name}.jpg`;
    const signed = await (await fetch(`${mock}/storage/v1/object/upload/sign/product-covers/${key}`, { method: 'POST', headers: { authorization: 'Bearer sb_secret_mock' } })).json();
    const put = await fetch(`${mock}/storage/v1${signed.url}`, { method: 'PUT', body: new Uint8Array(bytes) });
    expect(put.status).toBe(200);
    matched.push(`${slug(e.months, e.dated, e.colour)}\t${e.months}\t${e.dated ? `dated ${e.from}-${e.to}` : 'undated'}\t${e.colour}\t${file}\t${createHash('sha256').update(bytes).digest('hex').slice(0, 12)}`);
  }
  expect(matched).toHaveLength(55);
  console.log(`covers matched (slug, months, format, colour, file, sha256 prefix):\n${matched.join('\n')}`);
}

test('diary edition review captures', async ({ browser }) => {
  test.skip(process.env.REVIEW_SET !== 'diary-editions', 'diary captures only');
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  await control({ shop: { addProducts: all.map(product) } });
  await uploadCovers();
  const { context, page } = await operatorPage(browser, '/diaries');
  try {
    await both(page, '/diaries', '01-diaries-11-products');
    await expect(page.locator('a[href^="/products/"]')).toHaveCount(11);
    await both(page, '/diaries?duration=12', '02-diaries-1-year');
    await expect(page.locator('a[href^="/products/"]')).toHaveCount(2);
    await both(page, '/diaries?colour=rose_beige', '03-diaries-colour-rose-beige');
    await both(page, `/products/${slug(12, true, 'aqua_2027')}`, '04-product-1-year-2027-dated');
    await both(page, `/products/${slug(6, false, 'oatmeal')}`, '05-product-6-month-undated');
    await both(page, '/#diaries', '06-home-diaries');
    // Every card's default and aqua preview are covers of the same duration, date format and record period.
    await page.goto('/diaries');
    const cards = page.locator('a[href^="/products/"]');
    const report: string[] = [];
    for (let i = 0; i < await cards.count(); i += 1) {
      const card = cards.nth(i);
      await card.hover();
      await expect(card.locator('img')).toHaveCount(2);
      const [shown, preview] = await card.locator('img').evaluateAll((list) => list.map((img) => (img as HTMLImageElement).src.split('/').pop()!));
      const href = await card.getAttribute('href');
      const edition = (file: string) => file.replace(/_photo_.*$/, '');
      expect(edition(preview), `${href}`).toBe(edition(shown));
      expect(preview.endsWith('_aqua_2027.jpg')).toBe(true);
      expect(shown).toBe(`${all[Number(href!.slice(-6)) - 1].name}.jpg`); // the default image is the linked SKU's own cover
      report.push(`${href}\t${shown}\t${preview}`);
    }
    console.log(`card default → preview:\n${report.join('\n')}`);
    await page.mouse.move(2, 2);
    // Card covers (DEC-074): default (varied), desktop hover (aqua preview), keyboard focus, colour filter, 360 px.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/diaries');
    const grid = page.locator('a[href^="/products/"]').first();
    await grid.scrollIntoViewIfNeeded();
    await page.mouse.move(2, 2);
    await shot(page, '09-cards-default', { viewportOnly: true });
    const card = page.getByRole('link', { name: /^하루를 모으는 다이어리 1년 · 2027 날짜형: / });
    await card.hover();
    await expect(card.locator('[data-preview]')).toHaveAttribute('data-preview', 'on');
    await page.waitForTimeout(400);
    await shot(page, '10-cards-hover-1y-dated', { viewportOnly: true });
    await page.mouse.move(2, 2);
    await page.waitForTimeout(400);
    await shot(page, '11-cards-hover-left', { viewportOnly: true });
    await page.goto('/diaries?colour=dusty_blue');
    await page.locator('a[href^="/products/"]').first().scrollIntoViewIfNeeded();
    await page.locator('a[href^="/products/"]').first().hover();
    await shot(page, '12-cards-colour-filter-hover-none', { viewportOnly: true });
    await page.goto('/');
    await page.locator('section#diaries article').first().scrollIntoViewIfNeeded();
    await page.locator('section#diaries article').nth(1).getByRole('link').first().hover();
    await page.waitForTimeout(400);
    await shot(page, '13-home-cards-hover-second', { viewportOnly: true });
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/diaries');
    await page.locator('a[href^="/products/"]').first().scrollIntoViewIfNeeded();
    await noOverflow(page);
    await shot(page, '14-cards-360', { viewportOnly: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/studio/products?category=diary&status=published');
    await page.getByRole('button', { name: /^이 페이지 \d+개 선택$/ }).click();
    await page.getByRole('group', { name: '상품 선택' }).scrollIntoViewIfNeeded();
    await shot(page, '07-studio-bulk-buttons', { viewportOnly: true });
    await page.setViewportSize({ width: 360, height: 780 });
    await page.getByRole('group', { name: '상품 선택' }).scrollIntoViewIfNeeded();
    await noOverflow(page);
    await shot(page, '07-studio-bulk-buttons-360', { viewportOnly: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: '준비 중으로 변경…' }).click();
    await page.getByRole('region', { name: '적용 전 확인' }).scrollIntoViewIfNeeded();
    await shot(page, '08-studio-draft-preview', { viewportOnly: true });
  } finally {
    await context.close();
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

/** Waits for the purchase card to stream in and every lazy image on the page to load, so full-page captures are complete. */
async function settle(page: Page) {
  await expect(page.locator('[data-diary-buy], #sale-status').first()).toBeVisible();
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 600) { await page.evaluate((top) => window.scrollTo(0, top), y); await page.waitForTimeout(60); }
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(() => page.evaluate(() => [...document.images].every((img) => img.complete && img.naturalWidth > 0))).toBe(true);
}

// TEST ONLY: review captures of the diary interior previews and the separate checkout (DEC-075), with each SKU's own
// cover (as above) and the committed preview pages. Run: REVIEW_SET=diary-previews-checkout pnpm exec playwright test
// -c playwright.review.config.ts diary
test('diary previews and checkout review captures', async ({ browser }) => {
  test.skip(process.env.REVIEW_SET !== 'diary-previews-checkout', 'diary preview captures only');
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  await control({ shop: { addProducts: all.map(product) } });
  await uploadCovers();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const defaults: [number, boolean, string][] = [[6, false, 'sage'], [12, true, 'oatmeal'], [12, false, 'dusty_blue'], [24, true, 'rose_beige'], [24, false, 'sage'],
    [36, true, 'oatmeal'], [36, false, 'dusty_blue'], [48, true, 'rose_beige'], [48, false, 'sage'], [60, true, 'oatmeal'], [60, false, 'dusty_blue']];
  try {
    // Each edition's default SKU (all preview pages in its own colour), desktop.
    for (const [i, [months, dated, colour]] of defaults.entries()) {
      await page.goto(`/products/${slug(months, dated, colour)}`);
      await settle(page);
      await shot(page, `${String(i + 1).padStart(2, '0')}-product-${months}m-${dated ? 'dated' : 'undated'}-${colour}`, { full: true });
    }
    // A non-default colour: the daily page in that colour, the rest labelled as the sample colour; desktop and 360 px.
    for (const width of [1440, 360]) {
      await page.setViewportSize({ width, height: width === 360 ? 780 : 900 });
      await page.goto(`/products/${slug(60, true, 'rose_beige')}`);
      await settle(page);
      await noOverflow(page);
      await shot(page, `20-product-5y-dated-rose-beige-${width}`, { full: true });
      await page.getByRole('list', { name: /내지 미리보기$/ }).locator('figure').nth(3).getByRole('link').click();
      await expect(page.getByRole('dialog').locator('[data-viewer-stage] img')).toBeVisible();
      await expect.poll(() => page.getByRole('dialog').locator('[data-viewer-stage] img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
      await page.waitForTimeout(400);
      await shot(page, `21-viewer-daily-rose-beige-${width}`, { viewportOnly: true });
      await page.keyboard.press('ArrowRight');
      await expect.poll(() => page.getByRole('dialog').locator('[data-viewer-stage] img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
      await page.waitForTimeout(300);
      await shot(page, `22-viewer-leap-day-${width}`, { viewportOnly: true });
      await page.keyboard.press('Escape');
    }
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto(`/products/${slug(6, false, 'aqua_2027')}`);
    await settle(page);
    await noOverflow(page);
    await shot(page, '23-product-6m-aqua-360', { full: true });
    // Checkout through Google login (mock), desktop and 360 px; nothing is ordered.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/products/${slug(60, true, 'rose_beige')}`);
    await page.locator('[data-diary-buy]').getByRole('link', { name: '구매하기' }).click();
    await page.getByRole('button', { name: 'Google로 계속하기' }).click();
    await expect(page).toHaveURL(new RegExp(`/checkout/${slug(60, true, 'rose_beige')}$`));
    for (const [months, dated, colour] of [[60, true, 'rose_beige'], [12, false, 'dusty_blue']] as const) {
      for (const width of [1440, 360]) {
        await page.setViewportSize({ width, height: width === 360 ? 780 : 900 });
        await page.goto(`/checkout/${slug(months, dated, colour)}`);
        await expect(page.locator('[data-checkout-product]')).toBeVisible();
        await expect.poll(() => page.evaluate(() => [...document.images].every((img) => img.complete && img.naturalWidth > 0))).toBe(true);
        await noOverflow(page);
        await shot(page, `30-checkout-${months}m-${dated ? 'dated' : 'undated'}-${colour}-${width}`, { full: true });
      }
    }
    // TEST ONLY: a realistic full-length Korean purchase notice, supplied as the mock database's active notice (the
    // owner's Studio template text, under a TEST ONLY version id). The app has no fallback text; production notices are
    // untouched. Collapsed and expanded, desktop and 360 px.
    const notice = { id: 'test-only-purchase-full-v1', ...noticeTemplates.purchase };
    await control({ shop: { activatePurchaseNotice: notice } });
    const target = slug(60, true, 'rose_beige');
    for (const width of [1440, 360]) {
      await page.setViewportSize({ width, height: width === 360 ? 780 : 900 });
      await page.goto(`/checkout/${target}`);
      const form = page.locator('form[data-consent-version]');
      await expect(form).toHaveAttribute('data-consent-version', notice.id);
      await expect(form.getByText(`안내 버전 ${notice.id}`)).toBeVisible();
      const full = form.locator('[data-notice-full]');
      const outline = form.getByRole('list', { name: '안내에 담긴 항목' });
      await expect(outline.getByRole('listitem')).toHaveText(['상품', '이용 범위', '결제와 입금 기한', '취소와 환불', '문의']);
      // Every line of the stored text is on the page, unchanged.
      const text = await full.innerText();
      for (const line of notice.body.split('\n').filter(Boolean)) expect(text.replace(/\s+/g, ' ')).toContain(line.replace(/^\[|\]$/g, '').replace(/^- /, '').replace(/\s+/g, ' '));
      const collapsed = await full.evaluate((el) => ({ client: el.clientHeight, scroll: el.scrollHeight }));
      expect(collapsed.scroll).toBeGreaterThan(collapsed.client); // collapsed: scrollable region
      await noOverflow(page);
      await full.scrollIntoViewIfNeeded();
      await shot(page, `31-checkout-notice-collapsed-${width}`, { full: true });
      await form.getByRole('button', { name: '전문 모두 펼치기' }).click();
      await expect(form.getByRole('button', { name: '전문 줄여 보기' })).toHaveAttribute('aria-expanded', 'true');
      const expanded = await full.evaluate((el) => ({ client: el.clientHeight, scroll: el.scrollHeight }));
      expect(expanded.scroll).toBeLessThanOrEqual(expanded.client + 1); // expanded: the whole text, no inner scroll
      await noOverflow(page);
      await shot(page, `32-checkout-notice-expanded-${width}`, { full: true });
      // Viewport captures down the expanded text, as a reader scrolls it.
      const { top, height } = await full.evaluate((el) => ({ top: el.getBoundingClientRect().top + window.scrollY, height: el.scrollHeight }));
      for (let y = 0, n = 1; y < height; y += 600, n += 1) {
        await page.evaluate((at) => window.scrollTo(0, at), top + y - 60);
        await page.waitForTimeout(150);
        await shot(page, `33-checkout-notice-expanded-${width}-part${n}`, { viewportOnly: true });
      }
    }
    expect((await (await fetch(`${mock}/__state`)).json()).shop.shopOrders).toHaveLength(0);
  } finally {
    await context.close();
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

// TEST ONLY: review captures of the diary hero layout (DEC-076) with each SKU's own cover. Run:
// REVIEW_SET=diary-layout pnpm exec playwright test -c playwright.review.config.ts diary
test('diary hero layout review captures', async ({ browser }) => {
  test.skip(process.env.REVIEW_SET !== 'diary-layout', 'diary layout captures only');
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  await control({ shop: { addProducts: all.map(product) } });
  await uploadCovers();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const editions: [number, boolean, string, string][] = [[6, false, 'sage', '6month-undated'], [12, true, 'oatmeal', '1year-dated'],
    [60, true, 'oatmeal', '5year-dated'], [60, false, 'dusty_blue', '5year-undated']];
  const heroShot = async (name: string) => {
    const hero = page.locator('[data-diary-hero]');
    await hero.scrollIntoViewIfNeeded();
    await hero.screenshot({ path: join(shotsRoot, `${name}.png`) });
  };
  try {
    for (const [months, dated, colour, label] of editions) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/products/${slug(months, dated, colour)}`);
      await settle(page);
      await expect(page.locator('[data-diary-intro]')).toBeVisible();
      await heroShot(`10-desktop-hero-${label}-${colour}`);
      await shot(page, `11-desktop-${label}-${colour}`, { full: true });
      await page.setViewportSize({ width: 360, height: 780 });
      await page.reload();
      await settle(page);
      await noOverflow(page);
      await heroShot(`12-mobile-hero-${label}-${colour}`);
    }
    // A colour chosen from the swatches (click): the introduction stays the edition's; the colour name follows.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/products/${slug(60, true, 'oatmeal')}`);
    await settle(page);
    await page.locator('[data-diary-colours]').getByRole('link', { name: '색상 로즈 베이지' }).click();
    await expect(page).toHaveURL(new RegExp(`/products/${slug(60, true, 'rose_beige')}$`));
    await settle(page);
    await heroShot('13-desktop-hero-5year-dated-colour-selected-rose_beige');
  } finally {
    await context.close();
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});

/**
 * Line-break audit (DEC-078): for every text node inside the diary detail content, find where the browser wrapped a
 * line and classify it — inside a word (no space at the break), inside a colour name (“더스티 / 블루”), or at a normal
 * space. Also reports horizontal overflow of the page and of any element.
 */
async function wrapAudit(page: Page) {
  return page.evaluate(() => {
    const names = ['더스티 블루', '로즈 베이지', '아쿠아 2027'];
    const roots = [...document.querySelectorAll('main h1, [data-diary-hero], main section, [data-preview-colours]')];
    // Text is read per block (p, li, h2, a block span …) across all of its text nodes, so a break at a node boundary —
    // e.g. just before a kept-phrase span: “볼 ⏎<span>수 있습니다.</span>” — is measured like any other break.
    const blockOf = (el: Element): Element => { let e: Element = el; while (e.parentElement && getComputedStyle(e).display === 'inline') e = e.parentElement; return e; };
    const blocks = new Map<Element, { node: Text; i: number }[]>();
    const seen = new Set<Node>();
    for (const root of roots) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        if (seen.has(node)) continue; seen.add(node);
        const el = node.parentElement!;
        if (el.closest('[aria-hidden="true"], .visuallyHidden, [role="dialog"]')) continue;
        const block = blockOf(el);
        const list = blocks.get(block) ?? []; blocks.set(block, list);
        for (let i = 0; i < node.length; i++) list.push({ node, i });
      }
    }
    const inside: string[] = []; const colour: string[] = []; const atSpaces: [string, string][] = []; const quoteSplit: string[] = [];
    // Same width estimate as lib/korean-wrap.ts ems(): Hangul 1 em, space 0.3, other characters 0.6.
    const emsOf = (t: string) => [...t].reduce((w, ch) => w + (/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3\u3000-\u30ff\u4e00-\u9fff]/.test(ch) ? 1 : ch === ' ' ? 0.3 : 0.6), 0);
    const range = document.createRange();
    for (const chars of blocks.values()) {
      const text = chars.map(({ node, i }) => node.data[i]).join('');
      let prevTop: number | null = null;
      for (let i = 0; i < chars.length; i++) {
        if (/\s/.test(text[i])) continue;
        range.setStart(chars[i].node, chars[i].i); range.setEnd(chars[i].node, chars[i].i + 1);
        const rect = range.getClientRects()[0];
        if (!rect) continue;
        if (prevTop !== null && rect.top > prevTop + 4) {
          const ctx = `${text.slice(Math.max(0, i - 12), i).trim()}⏎${text.slice(i, i + 12).trim()}`;
          const spaced = /\s$/.test(text.slice(0, i));
          if (spaced) { const open = text.lastIndexOf('‘', i); const close = text.indexOf('’', open); if (open >= 0 && open < i && close >= i && emsOf(text.slice(open, close + 1)) <= 15) quoteSplit.push(ctx); }
          if (spaced) atSpaces.push([text.slice(0, i).trimEnd().split(/\s/).pop() ?? '', text.slice(i).split(/\s/)[0]]);
          // Inside a word: between letters/digits, or after a middle dot inside a short dot-joined word (“목차·이달·이전·⏎다음”).
          const word = `${text.slice(0, i).split(/\s/).pop()}${text.slice(i).split(/\s/)[0]}`;
          if (!spaced && ((/[가-힣A-Za-z0-9]$/.test(text.slice(0, i)) && /^[가-힣A-Za-z0-9]/.test(text.slice(i))) || (/·$/.test(text.slice(0, i)) && emsOf(word) <= 15))) inside.push(ctx);
          else if (names.some((n) => { const at = text.indexOf(n); return at >= 0 && at < i && i < at + n.length; })) colour.push(ctx);
        }
        prevTop = rect.top;
      }
    }
    const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const wide = [...document.querySelectorAll('main *')].filter((el) => { const r = el.getBoundingClientRect(); return r.right > document.documentElement.clientWidth + 1 && getComputedStyle(el).position !== 'fixed' && !el.closest('[role="dialog"], .visuallyHidden'); }).length;
    // A kept-phrase span must look exactly like the text around it: inline, same size, weight and colour.
    const restyled = [...document.querySelectorAll('main span')].filter((el) => getComputedStyle(el).whiteSpace === 'nowrap' && getComputedStyle(el.parentElement!).whiteSpace !== 'nowrap' && !el.matches('[data-exact-colour]') && !el.closest('[data-diary-colours] li, [role="dialog"], a, button') && el.getBoundingClientRect().width > 1)
      .filter((el) => { const a = getComputedStyle(el); const b = getComputedStyle(el.parentElement!);
        return a.display !== 'inline' || a.fontSize !== b.fontSize || a.fontWeight !== b.fontWeight || a.color !== b.color || a.lineHeight !== b.lineHeight; })
      .map((el) => el.textContent ?? '');
    // The action sentence: one line wherever its whole width fits the column (it may wrap only where it cannot).
    const action = document.querySelector<HTMLElement>('[data-preview-action]');
    let actionLines = 0; let actionFits = false;
    if (action) {
      const probe = action.cloneNode(true) as HTMLElement; probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;width:auto';
      action.parentElement!.append(probe); actionFits = probe.getBoundingClientRect().width <= action.getBoundingClientRect().width + 0.5; probe.remove();
      const r = document.createRange(); r.selectNodeContents(action);
      actionLines = new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
    }
    return { inside, colour, spaced: atSpaces, quoteSplit, overflow, wide, restyled, actionLines, actionFits };
  });
}

// TEST ONLY: Korean line-wrapping audit and captures for all 11 editions at 360, 390, 768, 1000 and 1440 px. Run:
// REVIEW_SET=diary-wrapping pnpm exec playwright test -c playwright.review.config.ts diary
test('diary wrapping audit and captures', async ({ browser }) => {
  test.skip(process.env.REVIEW_SET !== 'diary-wrapping', 'diary wrapping audit only');
  test.setTimeout(600_000);
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  await control({ shop: { addProducts: all.map(product) } });
  await uploadCovers();
  const phase = process.env.WRAP_PHASE ?? 'after';
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const report: Record<string, unknown>[] = [];
  // Every edition in a colour with a two-word name where possible (rose beige / dusty blue / aqua 2027 in turn).
  const picks: [number, boolean, string][] = [[6, false, 'dusty_blue'], [12, true, 'rose_beige'], [12, false, 'dusty_blue'], [24, true, 'aqua_2027'],
    [24, false, 'rose_beige'], [36, true, 'dusty_blue'], [36, false, 'aqua_2027'], [48, true, 'rose_beige'], [48, false, 'dusty_blue'], [60, true, 'rose_beige'], [60, false, 'aqua_2027']];
  try {
    for (const width of [360, 390, 430, 768, 1000, 1440]) {
      await page.setViewportSize({ width, height: width < 700 ? 800 : 900 });
      for (const [months, dated, colour] of picks) {
        const target = slug(months, dated, colour);
        await page.goto(`/products/${target}`);
        await expect(page.locator('[data-diary-buy]')).toBeVisible();
        const { spaced, ...result } = await wrapAudit(page);
        const split = spaced.filter(([a, b]) => keepTogether(a, b)).map(([a, b]) => `${a}⏎${b}`);
        // A line must not start with a dependent noun (“수 있습니다”, “것”, “때”) cut off from the word it depends on.
        // A predicate after its subject (“줄이 / 있습니다.”) is an ordinary place to break and is not flagged.
        const dangling = spaced.filter(([, b]) => /^(수|것|때)(?![요])/.test(b)).map(([a, b]) => `${a}⏎${b}`);
        const actionBroken = result.actionFits && result.actionLines !== 1 ? [`${result.actionLines} lines`] : [];
        report.push({ width, edition: `${months}m-${dated ? 'dated' : 'undated'}-${colour}`, ...result, split, dangling, actionBroken });
        if ([360, 1440].includes(width) && ['12m-undated', '60m-dated', '6m-undated'].includes(`${months}m-${dated ? 'dated' : 'undated'}`)) {
          const tag = `${months}m-${dated ? 'dated' : 'undated'}-${colour}-${width}`;
          await page.locator('[data-diary-hero]').scrollIntoViewIfNeeded();
          await page.locator('[data-diary-hero]').screenshot({ path: join(shotsRoot, `${phase}-hero-${tag}.png`) });
          await page.locator('[data-diary-contents]').scrollIntoViewIfNeeded();
          await shot(page, `${phase}-contents-${tag}`, { viewportOnly: true });
          await page.getByRole('list', { name: /내지 미리보기$/ }).locator('figure').nth(3).scrollIntoViewIfNeeded();
          await shot(page, `${phase}-preview-caption-${tag}`, { viewportOnly: true });
        }
      }
    }
  } finally {
    await context.close();
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
  writeFileSync(join(shotsRoot, `${phase}-audit.json`), JSON.stringify(report, null, 1));
  const total = (key: 'inside' | 'colour' | 'split' | 'restyled' | 'dangling' | 'quoteSplit' | 'actionBroken') => report.reduce((n, r) => n + (r[key] as string[]).length, 0);
  console.log(`${phase}: inside-word breaks ${total('inside')}, colour-name breaks ${total('colour')}, breaks inside kept units ${total('split')}, restyled kept spans ${total('restyled')}, dangling line starts ${total('dangling')}, split quoted names ${total('quoteSplit')}, broken action sentence ${total('actionBroken')}, page overflow ${report.filter((r) => (r.overflow as number) > 0).length}, wide elements ${report.reduce((n, r) => n + (r.wide as number), 0)}`);
  if (phase === 'after') {
    expect(total('inside'), JSON.stringify(report.flatMap((r) => (r.inside as string[]).map((x) => `${r.width} ${r.edition}: ${x}`)).slice(0, 20))).toBe(0);
    expect(total('colour')).toBe(0);
    expect(total('restyled'), JSON.stringify([...new Set(report.flatMap((r) => r.restyled as string[]))].slice(0, 20))).toBe(0);
    expect(total('split'), JSON.stringify(report.flatMap((r) => (r.split as string[]).map((x) => `${r.width} ${r.edition}: ${x}`)).slice(0, 20))).toBe(0);
    const list = (key: string) => JSON.stringify(report.flatMap((r) => (r[key] as string[]).map((x) => `${r.width} ${r.edition}: ${x}`)).slice(0, 20));
    expect(total('dangling'), list('dangling')).toBe(0);
    expect(total('quoteSplit'), list('quoteSplit')).toBe(0);
    expect(total('actionBroken'), list('actionBroken')).toBe(0);
    expect(report.every((r) => r.overflow === 0 && r.wide === 0)).toBe(true);
  }
});

// TEST ONLY: the reported page (1년 만년형, 더스티 블루) scanned every 10 px from 320 to 1920: the full action
// sentence “페이지를 누르면 크게 볼 수 있습니다.” is one line wherever it fits, never “볼 / 수 있습니다.”, and nothing
// overflows. Readable element captures of the two introductions at widths around the old break.
// REVIEW_SET=diary-wrapping pnpm exec playwright test -c playwright.review.config.ts diary -g "action sentence"
test('diary preview action sentence scan', async ({ browser }) => {
  test.skip(process.env.REVIEW_SET !== 'diary-wrapping', 'diary wrapping audit only');
  test.setTimeout(600_000);
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  await control({ shop: { addProducts: all.map(product) } });
  await uploadCovers();
  const phase = process.env.WRAP_PHASE ?? 'after';
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const problems: string[] = []; const changes: string[] = [];
  try {
    await page.goto(`/products/${slug(12, false, 'dusty_blue')}`);
    await expect(page.locator('[data-preview-action]')).toHaveText('페이지를 누르면 크게 볼 수 있습니다.');
    let previous = '';
    for (let width = 320; width <= 1920; width += 10) {
      await page.setViewportSize({ width, height: 900 });
      const state = await page.evaluate(() => {
        const lines = (el: Element) => { const out: string[] = []; const r = document.createRange(); let cur = ''; let top: number | null = null;
          const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          for (let n = w.nextNode(); n; n = w.nextNode()) for (let i = 0; i < n.textContent!.length; i++) {
            r.setStart(n, i); r.setEnd(n, i + 1); const rect = r.getClientRects()[0]; const ch = n.textContent![i];
            if (rect && !/\s/.test(ch) && top !== null && rect.top > top + 4) { out.push(cur.trim()); cur = ''; }
            if (rect && !/\s/.test(ch)) top = rect.top; cur += ch; }
          out.push(cur.trim()); return out; };
        const action = document.querySelector('[data-preview-action]')!;
        const probe = action.cloneNode(true) as HTMLElement; probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap';
        action.parentElement!.append(probe); const fits = probe.getBoundingClientRect().width <= action.getBoundingClientRect().width + 0.5; probe.remove();
        return { action: lines(action), lede: lines(document.querySelector('[data-preview-colours] p')!), fits,
          // Page content only: at 320 px the site header's menu button overflows by 2 px on every page (pre-existing,
          // also on workbook pages; outside this change).
          overflow: Math.max(0, ...[...document.querySelectorAll('main *')].map((el) => el.getBoundingClientRect().right - document.documentElement.clientWidth)) };
      });
      if (state.fits && state.action.length !== 1) problems.push(`${width}: action on ${state.action.length} lines though it fits`);
      if (state.action.some((line, i) => i > 0 && /^(수|있)/.test(line))) problems.push(`${width}: action breaks before “${state.action.find((l, i) => i > 0 && /^(수|있)/.test(l))}”`);
      if (state.lede.concat(state.action).some((line) => /^(수 |것|때)/.test(line))) problems.push(`${width}: a line starts with a dependent word: ${JSON.stringify(state.lede.concat(state.action))}`);
      if (state.overflow > 0.5) problems.push(`${width}: content wider than the viewport by ${state.overflow}`);
      const key = JSON.stringify([state.lede.length, state.action]);
      if (key !== previous) { changes.push(`${width}: lede ${state.lede.length} lines, action ${JSON.stringify(state.action)}`); previous = key; }
    }
    console.log(`action sentence scan (320–1920 px, every 10 px): ${problems.length} problems; layout changes:\n  ${changes.join('\n  ')}`);
    // Readable captures of “안에 담긴 구성” and “내지 미리보기” at the reported desktop width and around the changes.
    for (const width of [1440, 1280, 1000, 760, 430, 390, 360]) {
      await page.setViewportSize({ width, height: 900 });
      for (const [name, heading] of [['contents', 'diary-contents'], ['preview-intro', 'diary-preview']] as const) {
        const section = page.locator(`section[aria-labelledby="${heading}"]`);
        await section.scrollIntoViewIfNeeded();
        const pageBox = (el: Element) => { const r = el.getBoundingClientRect(); return { y: r.top + window.scrollY, height: r.height }; };
        const box = await section.evaluate(pageBox);
        const listTop = name === 'preview-intro' ? (await section.getByRole('list', { name: /내지 미리보기$/ }).evaluate(pageBox)).y : box.y + box.height;
        await page.screenshot({ path: join(shotsRoot, `${phase}-${name}-1year-undated-dusty_blue-${width}.png`), fullPage: true,
          clip: { x: 0, y: box.y - 16, width, height: Math.min(listTop - box.y + 40, box.height + 32) } });
      }
    }
  } finally {
    await context.close();
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
  expect(problems, problems.slice(0, 20).join('\n')).toEqual([]);
});

// TEST ONLY: “안에 담긴 구성” grid (DEC-080) for all 11 editions at 360, 768, 1000, 1280 and 1440 px: columns, the
// id order, reading order (visual = DOM, row by row), every item one cell (none spans), the last row 페이지 이동 |
// 2월 29일 (or 페이지 이동 alone on the left), no overflow, and the height saved against one column.
// REVIEW_SET=diary-contents-grid pnpm exec playwright test -c playwright.review.config.ts diary -g "contents grid"
test('diary contents grid', async ({ browser }) => {
  test.skip(process.env.REVIEW_SET !== 'diary-contents-grid', 'diary contents grid only');
  test.setTimeout(600_000);
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  await control({ shop: { addProducts: all.map(product) } });
  await uploadCovers();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const picks: [number, boolean, string][] = [[6, false, 'dusty_blue'], [12, true, 'rose_beige'], [12, false, 'dusty_blue'], [24, true, 'aqua_2027'],
    [24, false, 'rose_beige'], [36, true, 'dusty_blue'], [36, false, 'aqua_2027'], [48, true, 'rose_beige'], [48, false, 'dusty_blue'], [60, true, 'rose_beige'], [60, false, 'aqua_2027']];
  const rows: string[] = []; const problems: string[] = [];
  try {
    for (const width of [360, 768, 1000, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const [months, dated, colour] of picks) {
        const edition = `${months}m-${dated ? 'dated' : 'undated'}`;
        await page.goto(`/products/${slug(months, dated, colour)}`);
        const list = page.locator('[data-diary-contents]');
        await expect(list).toBeVisible();
        const r = await list.evaluate((ul) => {
          const items = [...ul.children].map((li) => { const b = li.getBoundingClientRect(); return { id: li.getAttribute('data-content')!, x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), clip: li.scrollWidth - li.clientWidth }; });
          const listBox = ul.getBoundingClientRect();
          const columns = new Set(items.map((i) => i.x)).size;
          const columnWidth = getComputedStyle(ul).gridTemplateColumns.split(' ').map(parseFloat);
          const visual = [...items].sort((a, b) => a.y - b.y || a.x - b.x).map((i) => i.id);
          const height = listBox.height;
          (ul as HTMLElement).style.gridTemplateColumns = '1fr'; const single = ul.getBoundingClientRect().height; (ul as HTMLElement).style.gridTemplateColumns = '';
          const cw = document.documentElement.clientWidth;
          const wide = [...document.querySelectorAll('main *')].filter((el) => el.getBoundingClientRect().right > cw + 0.5 && !el.closest('[role="dialog"]')).length;
          const role = ul.getAttribute('role'); const style = getComputedStyle(ul).listStyleType;
          const fonts = [...ul.querySelectorAll('li > span')].map((s) => getComputedStyle(s).fontSize);
          const sectionHeight = Math.round(ul.closest('section')!.getBoundingClientRect().height);
          return { items, ids: items.map((i) => i.id), visual, columns, columnWidth, sectionHeight, height: Math.round(height), single: Math.round(single), listWidth: Math.round(listBox.width), wide, role, style, fonts: [...new Set(fonts)] };
        });
        rows.push(`${width} ${edition}: ${r.columns} col, list ${r.listWidth}px, height ${r.height}px (one column ${r.single}px), section ${r.sectionHeight}px`);
        if (JSON.stringify(r.visual) !== JSON.stringify(r.ids)) problems.push(`${width} ${edition}: visual order ${r.visual} ≠ DOM ${r.ids}`);
        const leapEdition = dated && months > 12;
        const order = leapEdition ? ['pages', 'daily', 'start', 'end', 'navigation', 'leap'] : ['pages', 'daily', 'start', 'end', 'navigation'];
        if (JSON.stringify(r.ids) !== JSON.stringify(order)) problems.push(`${width} ${edition}: order ${r.ids}`);
        // Every item is exactly one column wide: none spans both.
        for (const i of r.items) if (Math.abs(i.w - r.columnWidth[0]) > 1) problems.push(`${width} ${edition}: ${i.id} is ${i.w}px, column ${r.columnWidth[0]}px`);
        const at = (id: string) => r.items.find((i) => i.id === id)!;
        if (r.columns === 2) {
          const left = r.items[0].x;
          if (at('navigation').x !== left) problems.push(`${width} ${edition}: 페이지 이동 not in the left cell`);
          if (leapEdition && (at('leap').y !== at('navigation').y || at('leap').x <= left)) problems.push(`${width} ${edition}: 2월 29일 not beside 페이지 이동`);
          if (at('navigation').y <= at('end').y) problems.push(`${width} ${edition}: 페이지 이동 not on the last row`);
        } else if (r.items.some((i, k) => k > 0 && i.y <= r.items[k - 1].y)) problems.push(`${width} ${edition}: single column not top to bottom`);
        if (r.items.some((i) => i.clip > 0) || r.wide > 0) problems.push(`${width} ${edition}: overflow`);
        if (r.role !== 'list' || r.style !== 'none') problems.push(`${width} ${edition}: list semantics/bullets`);
        if (r.fonts.length !== 1 || r.fonts[0] !== '16px') problems.push(`${width} ${edition}: text size ${r.fonts}`);
        const expectColumns = r.listWidth >= 2 * 384 + 24 ? 2 : 1;
        if (r.columns !== expectColumns) problems.push(`${width} ${edition}: ${r.columns} columns for a ${r.listWidth}px list`);
        if (r.columns === 2 && !(r.height < r.single)) problems.push(`${width} ${edition}: two columns not shorter`);
        if (['12m-undated', '60m-dated', '6m-undated'].includes(edition) && [360, 768, 1000, 1440].includes(width)) {
          const section = page.locator('section[aria-labelledby="diary-contents"]');
          await section.scrollIntoViewIfNeeded();
          await section.screenshot({ path: join(shotsRoot, `contents-${edition}-${colour}-${width}.png`) });
          if (edition === '12m-undated' && width === 1440) {
            // The contents section with the preview introduction below it: clearly separated.
            const preview = page.locator('section[aria-labelledby="diary-preview"]');
            const box = await section.evaluate((el) => { const b = el.getBoundingClientRect(); return { y: b.top + scrollY }; });
            const end = await preview.locator('ol').evaluate((el) => el.getBoundingClientRect().top + scrollY);
            await page.screenshot({ path: join(shotsRoot, `contents-and-preview-intro-${edition}-${colour}-${width}.png`), fullPage: true, clip: { x: 0, y: box.y - 16, width, height: end - box.y + 40 } });
          }
        }
      }
    }
  } finally {
    await context.close();
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
  writeFileSync(join(shotsRoot, 'contents-grid.txt'), rows.join('\n'));
  console.log(rows.filter((x) => /12m-undated|60m-dated/.test(x)).join('\n'));
  expect(problems, problems.slice(0, 20).join('\n')).toEqual([]);
});

// TEST ONLY: /diaries catalog layout and filters (DEC-081) with all 55 SKUs published (11 products) and real covers.
// Layout per width, the sticky sidebar on a short window, combined/cleared/empty filters, URL restore, back/forward,
// the phone panel (keyboard, focus return, results button), switching layouts, exact SKU links and no overflow.
// REVIEW_SET=diary-catalog pnpm exec playwright test -c playwright.review.config.ts diary -g "catalog"
test('diary catalog layout and filters', async ({ browser }) => {
  test.skip(process.env.REVIEW_SET !== 'diary-catalog', 'diary catalog only');
  test.setTimeout(600_000);
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  await control({ shop: { addProducts: all.map(product) } });
  await uploadCovers();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const problems: string[] = []; const notes: string[] = [];
  const cards = page.locator('[data-diary-catalog] a[href^="/products/"]');
  const layout = () => page.evaluate(() => {
    const side = document.querySelector('[data-diary-catalog] aside'); const panel = document.querySelector('[data-filter-panel]');
    const tiles = [...document.querySelectorAll('[data-diary-catalog] a[href^="/products/"]')];
    const xs = new Set(tiles.map((t) => Math.round(t.getBoundingClientRect().left)));
    const titleLines = tiles.map((t) => { const h = t.querySelector('h3')!; return Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight)); });
    const cw = document.documentElement.clientWidth;
    const wide = [...document.querySelectorAll('main *')].filter((el) => el.getBoundingClientRect().right > cw + 0.5).map((el) => el.tagName + '.' + el.className).slice(0, 3);
    const visible = (el: Element | null) => !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
    const sideBox = side?.getBoundingClientRect(); const firstCard = tiles[0]?.getBoundingClientRect();
    return { sidebar: visible(side), panel: visible(panel), columns: xs.size, cardWidth: Math.round(tiles[0]?.getBoundingClientRect().width ?? 0),
      maxTitleLines: Math.max(...titleLines), wide, firstCardTop: Math.round((firstCard?.top ?? 0) + scrollY), sideTop: Math.round((sideBox?.top ?? 0) + scrollY),
      titleSize: getComputedStyle(tiles[0].querySelector('h3')!).fontSize };
  });
  try {
    // 1. Layout per width (and a short desktop window).
    for (const [width, height] of [[360, 780], [390, 844], [768, 1024], [1000, 800], [1280, 800], [1440, 900], [1280, 600]] as const) {
      await page.setViewportSize({ width, height });
      await page.goto('/diaries');
      await expect(cards).toHaveCount(11);
      const l = await layout();
      notes.push(`${width}×${height}: sidebar ${l.sidebar}, panel ${l.panel}, ${l.columns} columns of ${l.cardWidth}px, title ≤ ${l.maxTitleLines} lines (${l.titleSize}), first card at ${l.firstCardTop}px`);
      if (l.sidebar !== width >= 900 || l.panel !== width < 900) problems.push(`${width}: sidebar ${l.sidebar} panel ${l.panel}`);
      if (l.wide.length) problems.push(`${width}: overflow ${l.wide}`);
      if (width >= 900 && l.cardWidth < 216) problems.push(`${width}: cards ${l.cardWidth}px`);
      if (width >= 900 && l.sideTop > l.firstCardTop + 2) problems.push(`${width}: sidebar starts below the results`);
      for (const img of await page.locator('[data-diary-catalog] img').all()) await img.scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollTo(0, 0));
      await shot(page, `catalog-${width}x${height}`, { viewportOnly: true });
      if (height === 600) {
        // Short window: the sticky sidebar scrolls on its own; its last filter is reachable by keyboard and visible.
        await page.evaluate(() => window.scrollTo(0, document.querySelector('[data-diary-catalog]')!.getBoundingClientRect().top + scrollY + 400));
        const side = page.locator('[data-diary-catalog] aside');
        const scrollable = await side.evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight, top: el.getBoundingClientRect().top }));
        const last = side.getByRole('link').last();
        await last.focus();
        const inView = await last.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
        notes.push(`short window: sidebar ${scrollable.ch}px tall showing ${scrollable.sh}px, stuck at ${Math.round(scrollable.top)}px; last filter in view when focused: ${inView}`);
        if (!inView) problems.push('short window: last filter not reachable');
        await shot(page, 'catalog-1280x600-scrolled', { viewportOnly: true });
      }
    }

    // 2. Desktop filters: combined, URL, exact SKU links, clear one, clear all, empty, back/forward, reload.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/diaries');
    const side = page.getByRole('navigation', { name: '다이어리 고르기', exact: true });
    await side.getByRole('list', { name: '기간' }).getByRole('link', { name: '3년', exact: true }).click();
    await expect(page).toHaveURL(/\/diaries\?duration=36$/);
    await expect(cards).toHaveCount(2);
    await side.getByRole('list', { name: '날짜 형식' }).getByRole('link', { name: '날짜형' }).click();
    await expect(page).toHaveURL(/duration=36&format=dated$/);
    await expect(cards).toHaveCount(1);
    await side.getByRole('list', { name: '색상' }).getByRole('link', { name: '로즈 베이지' }).click();
    await expect(page).toHaveURL(/duration=36&format=dated&colour=rose_beige$/);
    await expect(cards).toHaveCount(1);
    if ((await cards.first().getAttribute('href')) !== `/products/${slug(36, true, 'rose_beige')}`) problems.push('colour filter: card is not the exact rose-beige SKU');
    await expect(page.locator('#diary-results')).toHaveText('다이어리 1종');
    await expect(page.getByRole('list', { name: '적용한 조건' }).getByRole('listitem')).toHaveText(['3년✕', '날짜형✕', '로즈 베이지✕']);
    await expect(page.locator('[data-diary-catalog] [data-filter-reset]:visible')).toHaveText('필터 초기화');
    await shot(page, 'catalog-1440-filtered', { viewportOnly: true });
    await page.reload();
    await expect(cards).toHaveCount(1);
    await expect(side.getByRole('link', { name: '로즈 베이지' })).toHaveAttribute('aria-current', 'true');
    await page.goBack(); await expect(page).toHaveURL(/duration=36&format=dated$/); await expect(cards).toHaveCount(1);
    await page.goBack(); await expect(page).toHaveURL(/duration=36$/); await expect(cards).toHaveCount(2);
    await page.goForward(); await expect(page).toHaveURL(/duration=36&format=dated$/);
    await page.goForward(); await expect(page).toHaveURL(/colour=rose_beige$/);
    await page.getByRole('link', { name: '날짜형 조건 빼기' }).click();
    await expect(page).toHaveURL(/duration=36&colour=rose_beige$/);
    await expect(cards).toHaveCount(2);
    for (const href of await cards.evaluateAll((as) => as.map((a) => a.getAttribute('href')))) {
      if (![slug(36, true, 'rose_beige'), slug(36, false, 'rose_beige')].map((x) => `/products/${x}`).includes(href!)) problems.push(`colour card ${href}`);
    }
    // 필터 초기화 (DEC-081): quiet text button, apart from the chips, keyboard-reachable, 44 px target; clears every filter.
    const reset = page.getByRole('link', { name: '필터 초기화' }).filter({ visible: true });
    await expect(reset).toHaveCount(1);
    const look = await reset.evaluate((el) => { const c = getComputedStyle(el); const r = el.getBoundingClientRect(); const chips = document.querySelector('[data-diary-catalog] ul[aria-label="적용한 조건"]')!.getBoundingClientRect();
      return { bg: c.backgroundColor, border: c.borderTopStyle, height: r.height, gap: Math.round(r.left - chips.right), href: el.getAttribute('href') }; });
    notes.push(`desktop reset: ${JSON.stringify(look)}`);
    if (look.bg !== 'rgba(0, 0, 0, 0)' || look.border !== 'none' || look.height < 44 || look.gap < 8 || look.href !== '/diaries') problems.push(`reset look ${JSON.stringify(look)}`);
    await page.getByRole('link', { name: '로즈 베이지 조건 빼기' }).focus();
    await page.keyboard.press('Tab'); // keyboard focus, so :focus-visible applies
    await expect(reset).toBeFocused();
    await shot(page, 'catalog-1440-filtered-reset-focus', { viewportOnly: true });
    const ring = await reset.evaluate((el) => getComputedStyle(el).outlineStyle);
    if (ring === 'none') problems.push('reset: no focus ring');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/diaries$/);
    await expect(cards).toHaveCount(11);
    await expect(page.locator('#diary-results')).toHaveText('다이어리 11종');
    await expect(page.getByRole('link', { name: '필터 초기화' }).filter({ visible: true })).toHaveCount(0); // only while a filter is active
    // One filter is enough to show it; combined filters cleared by mouse too.
    await page.goto('/diaries?colour=sage'); await expect(page.getByRole('link', { name: '필터 초기화' }).filter({ visible: true })).toHaveCount(1);
    await page.goto('/diaries?duration=24&format=undated&year=2027&colour=sage');
    await expect(cards).toHaveCount(0);
    await page.getByRole('link', { name: '필터 초기화' }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/diaries$/); await expect(cards).toHaveCount(11);
    await page.goto('/diaries?format=undated&year=2028');
    await expect(page.getByText('고른 조건에 맞는 다이어리가 없습니다')).toBeVisible();
    await expect(page.locator('#diary-results')).toHaveText('다이어리 0종');
    await shot(page, 'catalog-1440-empty', { viewportOnly: true });
    // Colour previews: unfiltered cards still show the aqua preview on hover (unchanged component).
    await page.goto('/diaries');
    const first = cards.first();
    await first.hover();
    notes.push(`hover preview images in first card: ${await first.locator('img').count()}`);

    // 3. Phone panel: closed, open, choose, Escape, results button, clear all; then switch to desktop.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/diaries');
    const summary = page.locator('[data-filter-panel] > summary');
    await expect(summary).toContainText('결과 11개');
    await shot(page, 'catalog-390-filters-closed', { viewportOnly: true });
    await summary.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-filter-panel]')).toHaveAttribute('open', '');
    await shot(page, 'catalog-390-filters-open', { viewportOnly: true });
    const phone = page.getByRole('navigation', { name: '다이어리 고르기 (모바일)' });
    await phone.getByRole('link', { name: '1년', exact: true }).click();
    await expect(page).toHaveURL(/duration=12$/);
    await expect(page.locator('[data-filter-panel]')).toHaveAttribute('open', ''); // stays open while choosing
    await expect(summary).toContainText('1개 적용');
    const focused = await page.evaluate(() => document.activeElement?.textContent);
    notes.push(`phone: focus after choosing 1년 → “${focused}”`);
    await phone.getByRole('link', { name: '만년형' }).click();
    await expect(page).toHaveURL(/duration=12&format=undated$/);
    await shot(page, 'catalog-390-filters-open-applied', { viewportOnly: true });
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-filter-panel]')).not.toHaveAttribute('open', '');
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe('SUMMARY');
    await summary.click();
    await page.getByRole('button', { name: /결과 1개 보기/ }).click();
    await expect(page.locator('[data-filter-panel]')).not.toHaveAttribute('open', '');
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('diary-results');
    await shot(page, 'catalog-390-filtered-results', { viewportOnly: true });
    await summary.click();
    const panelReset = page.locator('[data-filter-panel]').getByRole('link', { name: '필터 초기화' });
    const panelLook = await panelReset.evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, height: el.getBoundingClientRect().height }));
    notes.push(`phone reset: ${JSON.stringify(panelLook)}`);
    if (panelLook.bg !== 'rgba(0, 0, 0, 0)' || panelLook.height < 44) problems.push(`phone reset ${JSON.stringify(panelLook)}`);
    await shot(page, 'catalog-390-filters-open-reset', { viewportOnly: true });
    await panelReset.click();
    await expect(page).toHaveURL(/\/diaries$/);
    await expect(cards).toHaveCount(11);
    await expect(summary).toContainText('결과 11개');
    await expect(page.locator('[data-filter-panel]')).toHaveAttribute('open', ''); // panel stays open after reset
    await expect(page.locator('[data-filter-panel]').getByRole('link', { name: '필터 초기화' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    // Hidden copies are never focus targets: on a phone no sidebar link is focusable, on desktop no panel link.
    const focusable = (sel: string) => page.locator(sel).evaluateAll((els) => els.filter((el) => (el as HTMLElement).offsetParent !== null).length);
    if (await focusable('[data-diary-catalog] aside a') !== 0) problems.push('phone: sidebar links focusable');
    await page.setViewportSize({ width: 1280, height: 800 });
    if (await focusable('[data-filter-panel] a') !== 0) problems.push('desktop: panel links focusable');
    if (!(await page.locator('[data-diary-catalog] aside').isVisible())) problems.push('resize: sidebar not shown');
    await page.setViewportSize({ width: 768, height: 1024 });
    if (await page.locator('[data-diary-catalog] aside').isVisible()) problems.push('resize: sidebar still shown at 768');
    await shot(page, 'catalog-768', { viewportOnly: true });
  } finally {
    await context.close();
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
  writeFileSync(join(shotsRoot, 'catalog.txt'), notes.join('\n'));
  console.log(notes.join('\n'));
  expect(problems, problems.join('\n')).toEqual([]);
});

// TEST ONLY: Korean line breaks on the public storefront (DEC-081): home, /diaries, /books, a workbook, the free
// workbook and the font page at seven widths (360–1440, with 430). Counts awkward breaks (inside a word, a line starting with “·” or a
// dangling 수/것/때, a split short quoted name or colour name, a one-word last line of ≤ 2 syllables) and overflow.
// REVIEW_SET=storefront-wrap pnpm exec playwright test -c playwright.review.config.ts diary -g "storefront wrapping"
test('storefront wrapping audit', async ({ browser }) => {
  test.skip(process.env.REVIEW_SET !== 'storefront-wrap', 'storefront wrapping only');
  test.setTimeout(900_000);
  const tag = process.env.WRAP_TAG ?? 'after';
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  await control({ shop: { addProducts: all.map(product) } });
  await uploadCovers();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  const lines: string[] = []; const totals: Record<string, number> = {};
  try {
    await page.goto('/books');
    const book = await page.locator('main a[href^="/books/"]').first().getAttribute('href');
    const routes = ['/', '/diaries', '/books', book!, '/free-workbook', '/fonts/fumiune', `/products/${slug(12, false, 'dusty_blue')}`, `/products/${slug(60, true, 'rose_beige')}`];
    if (book !== '/books/bimoji-monthly-01') throw new Error(`first workbook is ${book}`);
    for (const width of [360, 390, 430, 768, 1000, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const route of routes) {
        await page.goto(route);
        await page.waitForLoadState('networkidle');
        const found = await page.evaluate(() => {
          const names = ['더스티 블루', '로즈 베이지', '아쿠아 2027'];
          const emsOf = (t: string) => [...t].reduce((w, ch) => w + (/[가-힣]/.test(ch) ? 1 : ch === ' ' ? 0.3 : 0.6), 0);
          const blockOf = (el: Element): Element => { let e: Element = el; while (e.parentElement && getComputedStyle(e).display === 'inline') e = e.parentElement; return e; };
          const blocks = new Map<Element, { node: Text; i: number }[]>();
          const walker = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
            const el = node.parentElement!;
            if (el.closest('[aria-hidden="true"], .visuallyHidden, [role="dialog"], script, style, svg') || !el.getClientRects().length) continue;
            const block = blockOf(el); const list = blocks.get(block) ?? []; blocks.set(block, list);
            for (let i = 0; i < node.length; i++) list.push({ node, i });
          }
          const out: Record<string, string[]> = { inside: [], dot: [], dangling: [], quote: [], colour: [], orphan: [] };
          const range = document.createRange();
          for (const chars of blocks.values()) {
            const text = chars.map(({ node, i }) => node.data[i]).join('');
            let prevTop: number | null = null; let lastBreak = -1;
            for (let i = 0; i < chars.length; i++) {
              if (/\s/.test(text[i])) continue;
              range.setStart(chars[i].node, chars[i].i); range.setEnd(chars[i].node, chars[i].i + 1);
              const rect = range.getClientRects()[0]; if (!rect) continue;
              if (prevTop !== null && rect.top > prevTop + 4) {
                lastBreak = i;
                const before = text.slice(0, i); const after = text.slice(i); const spaced = /\s$/.test(before);
                const ctx = `${before.slice(-14).trim()}⏎${after.slice(0, 14).trim()}`;
                if (!spaced && /[가-힣A-Za-z0-9]$/.test(before) && /^[가-힣A-Za-z0-9]/.test(after)) out.inside.push(ctx);
                else if (/^[·,.)]/.test(after)) out.dot.push(ctx);
                else if (/^(수|것|때)(\s|$)/.test(after)) out.dangling.push(ctx);
                else if (names.some((n) => { const at = text.indexOf(n); return at >= 0 && at < i && i < at + n.length; })) out.colour.push(ctx);
                else if (spaced) { const open = text.lastIndexOf('‘', i - 1); const close = text.indexOf('’', open); if (open >= 0 && close >= i && emsOf(text.slice(open, close + 1)) <= 15) out.quote.push(ctx); }
              }
              prevTop = rect.top;
            }
            const tail = lastBreak >= 0 ? text.slice(lastBreak).trim() : '';
            if (lastBreak >= 0 && /^[가-힣]{1,2}[.!?]?$/.test(tail) && text.trim().length > 20) out.orphan.push(`…${text.slice(Math.max(0, lastBreak - 14), lastBreak).trim()}⏎${tail}`);
          }
          const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          return { ...out, overflow: overflow > 0 ? [`${overflow}px`] : [] };
        });
        for (const [kind, list] of Object.entries(found)) {
          totals[kind] = (totals[kind] ?? 0) + list.length;
          for (const item of list) lines.push(`${width} ${route} ${kind}: ${item}`);
        }
      }
    }
    // Element captures of representative fixes (same spots as the live “before” captures).
    const spots: [string, string, number, (p: Page) => ReturnType<Page['locator']>][] = [
      ['diary-guide-1440', '/diaries', 1440, (p) => p.locator('section[aria-labelledby="diary-choose"]')],
      ['free-caption-390', '/free-workbook', 390, (p) => p.locator('figure').filter({ hasText: '쉼표 · 마침표' }).first()],
      ['free-facts-390', '/free-workbook', 390, (p) => p.locator('section').filter({ hasText: '워크북 구성' }).first()],
      ['workbook-caption-360', book!, 360, (p) => p.locator('figure').filter({ hasText: '후리가나' }).first()],
      ['workbook-usage-360', book!, 360, (p) => p.locator('section[aria-labelledby="issue-usage"]')],
      ['diary-cards-360', '/diaries', 360, (p) => p.locator('main a[href^="/products/"]').first()],
    ];
    mkdirSync(shotsRoot, { recursive: true });
    for (const [name, route, width, find] of spots) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(route); await page.waitForLoadState('networkidle');
      const el = find(page); await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
      await el.screenshot({ path: join(shotsRoot, `${tag.toUpperCase()}-${name}.png`) });
    }
  } finally {
    await context.close();
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
  const summary = `TOTALS ${JSON.stringify(totals)}`;
  mkdirSync(shotsRoot, { recursive: true });
  writeFileSync(join(shotsRoot, `storefront-wrap-${tag}.txt`), [summary, ...lines].join('\n'));
  console.log(summary);
  if (tag === 'after') expect(Object.values(totals).every((n) => n === 0), lines.slice(0, 20).join('\n')).toBe(true);
});
