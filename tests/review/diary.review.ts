// TEST ONLY: review captures of the diary editions (DEC-073, DEC-074): /diaries with all 55 SKUs published (11 products),
// the 1-year filter, a colour filter, product pages, the homepage, the card covers with their aqua preview and the
// Studio bulk buttons. Run: REVIEW_SET=diary-editions pnpm exec playwright test -c playwright.review.config.ts diary
// Realistic synthetic data: “하루를 모으는 다이어리 …” titles and the approved prices. Covers: each SKU's own cover from
// the owner's cover folder (DIARY_COVER_DIR, default ~/Documents/다이어리/상품표지), read-only, matched by its
// 상품등록_manifest.csv metadata (duration, date format, record period, colour) and checked against manifest.csv's
// SHA-256, then uploaded to the local mock only. Nothing is copied into the repository; a missing or mismatched
// cover fails the run instead of being replaced by another product's cover.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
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
    const roots = [...document.querySelectorAll('[data-diary-hero], main section, [data-preview-colours]')];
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
