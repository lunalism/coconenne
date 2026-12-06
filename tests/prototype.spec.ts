import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

test('T01: storefront, sample and FUMIUNE work on desktop and 360px', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('쓰는 즐거움');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: info.outputPath(`storefront-${width}.png`), fullPage: true });
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: '본문 바로가기' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();
    await page.getByRole('link', { name: '가을 교재 내지 미리보기', exact: true }).click();
    await expect(page).toHaveURL(/\/books\/autumn$/);
    await page.goto('/');
    await page.getByRole('link', { name: '무료 체험본 살펴보기', exact: true }).click();
    await expect(page).toHaveURL(/\/samples$/);
    await page.goto('/');
    await page.locator('#books').getByRole('link', { name: '교재 안내', exact: true }).click();
    await expect(page).toHaveURL(/\/books$/);
    await page.getByRole('link', { name: /봄을 쓰는 시간/ }).click();
    await expect(page.getByRole('heading', { name: '봄을 쓰는 시간', exact: true })).toBeVisible();
    await page.getByRole('link', { name: '무료 체험', exact: true }).first().click();
    const sample = page.waitForEvent('download');
    await page.getByRole('link', { name: '무료 샘플 PDF 받기' }).click();
    expect((await sample).suggestedFilename()).toBe('coconenne-demo-sample.pdf');
    await page.getByRole('link', { name: 'FUMIUNE', exact: true }).click();
    await expect(page.getByRole('heading', { name: '개발 현황' })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('T02/T04/T06/T12/T21: simulated payment, receipt, library and remedy', async ({ page, browser, baseURL }) => {
  await page.goto('/library');
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole('button', { name: '체험 회원으로 입장', exact: true }).click();
  await expect(page.getByText('여름을 쓰는 시간')).toBeVisible();
  await expect(page.getByText('가을을 쓰는 시간')).toHaveCount(0);
  expect((await page.goto('/admin'))?.status()).toBe(403);
  expect((await page.goto('/orders/DEMO-103'))?.status()).toBe(404);

  const admin = await browser.newPage({ baseURL });
  await admin.goto('/login');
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

  await page.goto('/orders/DEMO-102');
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
    target.request.post('/api/receipt', { data, headers: { Origin: source } });
  expect((await post(page, { action: 'issue', id: 'DEMO-101', consent: true })).status()).toBe(401);
  await page.goto('/login');
  await page.getByRole('button', { name: '체험 회원으로 입장', exact: true }).click();
  await expect(page).toHaveURL(/\/library$/);
  expect((await post(page, { action: 'issue', id: 'DEMO-101', consent: true }, 'https://example.invalid')).status()).toBe(403);
  const issue = await post(page, { action: 'issue', id: 'DEMO-101', consent: true });
  expect(issue.ok()).toBe(true);
  const attempt = await issue.json();
  const other = await browser.newPage({ baseURL });
  await other.goto('/login');
  await other.getByRole('button', { name: '체험 회원으로 입장', exact: true }).click();
  await expect(other).toHaveURL(/\/library$/);
  expect((await post(other, { action: 'transfer', ...attempt })).status()).toBe(403);
  await page.goto('/library/DEMO-101/history');
  await expect(page.getByText('전체 파일 수신 확인 0회')).toBeVisible();
  await other.close();
});
