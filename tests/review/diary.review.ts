// TEST ONLY: review captures of the diary editions (DEC-073): /diaries with all 55 SKUs published (11 products),
// the 1-year filter, a colour filter, product pages (dated and six-month), the homepage section and the Studio
// bulk buttons. Run: REVIEW_SET=diary-editions pnpm exec playwright test -c playwright.review.config.ts diary
// Realistic synthetic data: the 55 editions with “하루를 모으는 다이어리 …” titles, the approved prices and the diary
// cover previews in public/covers (one per colour; never a workbook cover). Local mock only.
import { expect, test, type Page } from '@playwright/test';
import { approved, editions, titleOf, type Edition } from './fixtures';
import { control, noOverflow, operatorPage, shot } from './support';

const coverOf: Record<string, string> = {
  sage: '/covers/diary-1year-dated-2027-sage.jpg', oatmeal: '/covers/diary-6month-undated-oatmeal.jpg', dusty_blue: '/covers/diary-2year-undated-dusty-blue.jpg',
  rose_beige: '/covers/diary-3year-dated-2027-2029-rose-beige.jpg', aqua_2027: '/covers/diary-5year-dated-2027-2031-aqua-2027.jpg',
};
// Display order as registered: 1–5 years dated, 1–5 years undated, six months.
const all = editions();
const product = (e: Edition, i: number) => ({
  id: `5e5e5e5e-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, slug: `diary-${String(i + 1).padStart(6, '0')}`, title: titleOf(e),
  description: `하루를 모으는 디지털 다이어리 PDF입니다. (TEST ONLY 합성 소개)`, cover_path: coverOf[e.colour], sort_order: 1000 + i, status: 'published',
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
