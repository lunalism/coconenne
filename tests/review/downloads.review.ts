// Studio → 다운로드 review captures (DEC-082). TEST ONLY synthetic customers on example.test; local mock only.
// REVIEW_SET=studio-downloads pnpm exec playwright test -c playwright.review.config.ts downloads
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { control, noOverflow, operatorPage, shot } from './support';

const show = async (page: Page, selector: string) => {
  await page.waitForLoadState('networkidle');
  await expect(page.locator(selector)).toBeVisible();
  await page.locator(selector).evaluate((el) => el.scrollIntoView({ block: 'start' }));
};
import { syntheticCustomers as c, syntheticDownloadAttempts, syntheticSaves } from '../support/download-fixture.mjs';

test('studio downloads: who and how often', async ({ browser }) => {
  const seeded = syntheticDownloadAttempts();
  await control({ provider: 'google', resetMfa: true, grant: null, products: [], rpc: [], shop: 'reset', downloadsMissing: false, downloadAttempts: seeded, downloadSaves: syntheticSaves(seeded) });
  const { context, page } = await operatorPage(browser, '/studio/downloads');
  try {
    await page.goto('/studio/downloads');
    await show(page, '[data-download-customers]');
    await shot(page, '01-desktop-customers', { full: true });
    await page.goto('/studio/downloads?q=testa001');
    await show(page, '[data-download-customers]');
    await shot(page, '02-desktop-search-order');
    await page.goto(`/studio/downloads?result=unverified&customer=${c.busy.id}`);
    await show(page, '[data-download-attempts]');
    await shot(page, '03-desktop-customer-detail');
    await page.goto(`/studio/downloads?q=testa001&customer=${c.kim.id}&view=activity`);
    await show(page, '[data-download-attempts]');
    await shot(page, '07-desktop-timeline');
    await page.goto(`/studio/downloads?customer=${c.kim.id}&view=activity&order=newest`);
    await show(page, '[data-download-attempts]');
    await shot(page, '08-desktop-timeline-newest');
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`/studio/downloads?customer=${c.kim.id}&view=activity`);
    await noOverflow(page);
    await show(page, '[data-download-attempts]');
    await shot(page, '09-mobile-timeline', { full: true });
    await page.goto('/studio/downloads');
    await noOverflow(page);
    await show(page, '[data-download-customers]');
    await shot(page, '04-mobile-customers');
    await show(page, '[data-download-attempts]');
    await shot(page, '05-mobile-attempts');
    await page.goto(`/studio/downloads?customer=${c.kim.id}`);
    await noOverflow(page);
    await show(page, '[data-download-attempts]');
    await shot(page, '06-mobile-customer-detail');
    await expect(page.locator('[data-selected-customer]')).toContainText('TEST 합성 김하늘');
  } finally {
    await context.close();
    await control({ shop: 'reset', grant: null, resetMfa: true, downloadAttempts: [], downloadSaves: [] });
  }
});
