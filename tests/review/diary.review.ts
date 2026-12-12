// TEST ONLY: review captures of the diary editions (DEC-073, DEC-074): /diaries with all 55 SKUs published (11 products),
// the 1-year filter, a colour filter, product pages, the homepage, the card covers with their aqua preview and the
// Studio bulk buttons. Run: REVIEW_SET=diary-editions pnpm exec playwright test -c playwright.review.config.ts diary
// Realistic synthetic data: “하루를 모으는 다이어리 …” titles and the approved prices. Covers: each SKU's own cover from
// the owner's cover folder (DIARY_COVER_DIR, default ~/Documents/다이어리/상품표지), read-only, matched by its
// 상품등록_manifest.csv metadata (duration, date format, record period, colour) and checked against manifest.csv's
// SHA-256, then uploaded to the local mock only. Nothing is copied into the repository; a missing or mismatched
// cover fails the run instead of being replaced by another product's cover.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { approved, editions, titleOf, type Edition } from './fixtures';
import { control, mock, noOverflow, operatorPage, shot } from './support';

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

test('diary edition review captures', async ({ browser }) => {
  test.skip(process.env.REVIEW_SET !== 'diary-editions', 'diary captures only');
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  await control({ shop: { addProducts: all.map(product) } });
  // Each SKU's own cover, uploaded to the local mock's public cover bucket (signed upload, as Studio does).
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
