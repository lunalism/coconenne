// TEST ONLY: review captures of Studio → 상품 (DEC-072): filters, selection scope, bulk status and language previews,
// outcomes, the edit route and phone layout. Run: REVIEW_SET=list pnpm exec playwright test -c playwright.review.config.ts list
// Fixture A (realistic): the 55 synthetic diary editions with real diary cover previews (public/covers/diary-*.jpg; no
// workbook cover on a diary), approved prices on some, one published. Fixture B (stress): a very long title, workbooks
// with and without languages, missing prices. Everything runs against the local Supabase mock.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { approved, editions, titleOf, type Edition } from './fixtures';
import { control, mockState, noOverflow, operatorPage, shot, shotsRoot } from './support';

const coverFor = (e: Edition) => (e.months === 6 ? '/covers/diary-6month-undated-oatmeal.jpg' : e.months === 24 ? '/covers/diary-2year-undated-dusty-blue.jpg'
  : e.months === 36 ? '/covers/diary-3year-dated-2027-2029-rose-beige.jpg' : e.months === 60 ? '/covers/diary-5year-dated-2027-2031-aqua-2027.jpg' : '/covers/diary-1year-dated-2027-sage.jpg');

test('product list review captures', async ({ browser }) => {
  test.skip(process.env.REVIEW_SET !== 'list', 'list captures only');
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], shop: 'reset' });
  await control({ shop: { seed: 'two' } });
  const products = editions().map((e, i) => ({
    id: `5e5e5e5e-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, slug: `diary-${String(i + 1).padStart(6, '0')}`,
    title: i === 54 ? `${titleOf(e)} — 아주 긴 제목 검토용 (TEST ONLY): 하루하루 기록을 모아 한 해를 돌아보는 디지털 다이어리, 표지 사진과 색상 이름이 함께 들어간 판` : titleOf(e),
    description: 'TEST ONLY 합성 소개', cover_path: coverFor(e), sort_order: 1000 + i, status: i === 0 ? 'published' : 'draft',
    price_krw: i < 20 ? approved[e.months] : null, category: 'diary', duration_months: e.months, dated: e.dated, year_from: e.from ?? null,
    month_from: e.dated ? 1 : null, year_to: e.to ?? null, month_to: e.dated ? 12 : null, colour: e.colour, issue_year: null, issue_month: null,
    series: i < 10 ? 'coconenne-diary' : null, verified: i % 7 !== 3,
    asset: { id: `6f6f6f6f-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, object_path: `test/${e.name}.pdf`, byte_length: 1000, sha256: 'a'.repeat(64) },
  }));
  const workbook = (n: number, extra: Record<string, unknown>) => ({ id: `7a7a7a7a-0000-4000-8000-${String(n).padStart(12, '0')}`, slug: `handwriting-00000${n}`,
    title: `TEST ONLY 손글씨 교재 ${n}`, description: 'TEST ONLY', cover_path: '/covers/bimoji-monthly-02.jpg', sort_order: 2000 + n, price_krw: null, status: 'draft',
    category: 'handwriting', duration_months: null, dated: null, year_from: null, month_from: null, year_to: null, month_to: null, colour: null, issue_year: null,
    issue_month: n + 1, series: null, target_language: null, explanation_language: null, ...extra });
  await control({ shop: { addProducts: [...products, workbook(1, { target_language: 'ja', explanation_language: 'ko' }), workbook(2, {})] } });
  const { context, page } = await operatorPage(browser, '/studio/products');
  const bulk = page.getByRole('group', { name: '상품 선택' });
  const preview = page.getByRole('region', { name: '적용 전 확인' });
  try {
    await page.goto('/studio/products');
    await shot(page, '01-list-default', { viewportOnly: true });
    await page.goto('/studio/products?category=diary&status=draft&price=none');
    await shot(page, '02-list-diary-filters-chips', { viewportOnly: true });
    await page.goto('/studio/products?category=diary');
    await bulk.getByRole('button', { name: '이 페이지 25개 선택' }).click();
    await page.getByRole('navigation', { name: '상품 목록 페이지' }).getByRole('link', { name: '2쪽' }).click();
    await expect(bulk.getByRole('status')).toContainText('다른 페이지 25개 포함');
    await page.getByRole('group', { name: '상품 선택' }).scrollIntoViewIfNeeded();
    await shot(page, '03-selection-other-pages', { viewportOnly: true });
    await bulk.getByRole('button', { name: '선택 해제' }).click();
    await page.goto('/studio/products?category=diary');
    for (const slug of ['diary-000001', 'diary-000002', 'diary-000004', 'diary-000021']) {
      const title = (await mockState()).shop.shopProducts.find((p: { slug: string }) => p.slug === slug).title;
      await page.getByRole('checkbox', { name: `${title} 선택` }).check();
    }
    await page.getByRole('button', { name: '공개(으)로…' }).click();
    await preview.scrollIntoViewIfNeeded();
    await shot(page, '04-publish-preview', { viewportOnly: true });
    await preview.getByRole('button', { name: '선택한 4개 검사·공개' }).click();
    await expect(page.getByRole('status').filter({ hasText: '적용 결과' })).toBeVisible();
    await shot(page, '05-publish-result-partly-blocked', { viewportOnly: true });
    await bulk.getByRole('button', { name: '선택 해제' }).click();
    await page.getByRole('checkbox', { name: `${titleOf(editions()[1])} 선택` }).check();
    await page.getByRole('button', { name: '보관(으)로…' }).click();
    await shot(page, '06-archive-preview', { viewportOnly: true });
    await control({ shop: { loseStatus: true } });
    await preview.getByRole('button', { name: '선택한 1개 보관(으)로 적용' }).click();
    await expect(page.getByRole('status').filter({ hasText: '결과 확인 필요' })).toBeVisible();
    await shot(page, '07-archive-result-unknown', { viewportOnly: true });
    await page.getByRole('button', { name: '같은 요청 다시 보내기' }).click();
    await expect(page.getByRole('status').filter({ hasText: '적용 결과' })).toContainText('이미 그 상태 1');
    await shot(page, '08-archive-resend-reconciled', { viewportOnly: true });
    await page.goto('/studio/products?category=handwriting');
    for (const name of ['TEST ONLY 손글씨 교재 1', 'TEST ONLY 손글씨 교재 2']) await page.getByRole('checkbox', { name: `${name} 선택` }).check();
    const languages = page.getByRole('group', { name: '교재 언어 바꾸기' });
    await languages.getByRole('combobox', { name: '새 언어 값' }).selectOption('ja');
    await languages.getByRole('button', { name: '확인하기…' }).click();
    await shot(page, '09-language-preview', { viewportOnly: true });
    await page.getByRole('button', { name: '취소' }).click();
    await page.goto('/studio/products?category=handwriting&target=none');
    await shot(page, '10-workbook-language-unset-filter', { viewportOnly: true });
    await page.goto('/studio/products/diary-000055?category=diary&page=3');
    await expect(page.getByRole('dialog')).toBeVisible();
    await shot(page, '11-edit-route-drawer', { viewportOnly: true });
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/studio/products?category=diary&status=draft');
    await noOverflow(page);
    await shot(page, '12-360-list', { viewportOnly: true });
    await page.getByRole('button', { name: /^필터 · / }).click();
    await noOverflow(page);
    await shot(page, '13-360-filter-open', { viewportOnly: true });
    await page.getByRole('button', { name: /^필터 · / }).click();
    await bulk.getByRole('button', { name: /^이 페이지/ }).click();
    await page.getByRole('button', { name: '보관(으)로…' }).click();
    await preview.scrollIntoViewIfNeeded();
    await noOverflow(page);
    await shot(page, '14-360-archive-preview', { full: true });
    writeFileSync(join(shotsRoot, 'NOTES.txt'), ['TEST ONLY list review captures (local mock; synthetic data).',
      'Fixture A: 55 synthetic diaries with public/covers/diary-*.jpg previews; approved prices on the first 20; diary-000001 published.',
      'Fixture B: a very long title (diary-000055), workbooks with and without languages, missing prices, unverified files on every 7th.'].join('\n') + '\n');
  } finally {
    await context.close();
    await control({ shop: 'reset', consent: false, grant: null, resetMfa: true });
  }
});
