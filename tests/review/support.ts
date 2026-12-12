// TEST ONLY helpers for the visual review captures (session 47).
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, Page } from '@playwright/test';
import { expect } from '@playwright/test';

export const app = 'http://127.0.0.1:3277';
export const mock = 'http://127.0.0.1:54329';
export const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
export const mockState = async () => (await fetch(`${mock}/__state`)).json();

/** Stable review location (git-ignored; not under test-results/, which Playwright clears). */
export const shotsRoot = join(process.cwd(), 'review-shots', process.env.REVIEW_SET ?? 'session-47');

/** A viewport screenshot (what the operator actually sees), and optionally the full page as well. */
export async function shot(page: Page, name: string, { full = false, viewportOnly = false } = {}) {
  mkdirSync(shotsRoot, { recursive: true });
  await page.waitForTimeout(150);
  if (!full || !viewportOnly) await page.screenshot({ path: join(shotsRoot, `${name}.png`) });
  if (full) await page.screenshot({ path: join(shotsRoot, `${name}-full.png`), fullPage: true });
}

export async function noOverflow(page: Page) {
  const wide = await page.evaluate(() => {
    const clipped = (el: Element) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o !== 'visible') return true; } return false; };
    return [...document.querySelectorAll('body *')].filter((el) => el.getBoundingClientRect().right > innerWidth + 1 && (!clipped(el) || getComputedStyle(el).position === 'absolute'))
      .slice(0, 8).map((el) => `${el.tagName.toLowerCase()}.${String((el as HTMLElement).className).slice(0, 50)} parent=${el.parentElement?.tagName.toLowerCase()}.${String(el.parentElement?.className).slice(0, 40)} w=${Math.round(el.getBoundingClientRect().width)} r=${Math.round(el.getBoundingClientRect().right)} pos=${getComputedStyle(el).position} "${(el.textContent ?? '').slice(0, 40)}"`);
  });
  const texts = await page.evaluate(() => {
    const out: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node && out.length < 6; node = walker.nextNode()) {
      const range = document.createRange(); range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.width > 0 && r.right > innerWidth + 1) out.push(`text r=${Math.round(r.right)} in ${node.parentElement?.tagName.toLowerCase()}.${String(node.parentElement?.className).slice(0, 50)} "${(node.textContent ?? '').slice(0, 50)}"`);
    }
    return out;
  });
  wide.push(...texts);
  if (wide.length) console.log(`overflow candidates:\n  ${wide.join('\n  ')}`);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
}

/** Signs in through the mock Google flow and enrols a TOTP authenticator (aal2), as the browser suite does. */
export async function operatorPage(browser: Browser, next: string, viewport = { width: 1440, height: 900 }) {
  const { totp } = await import('../support/totp.mjs');
  const context = await browser.newContext({ baseURL: app, viewport });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: app });
  const page = await context.newPage();
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await page.waitForLoadState('networkidle');
  await control({ grant: { enroll_until: new Date(Date.now() + 30 * 60_000).toISOString(), revoked: false } });
  await page.goto('/studio');
  await page.getByLabel('인증 앱 이름').fill('review');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  const secret = (await page.getByTestId('totp-secret').innerText()).trim();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp(secret));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await expect(page).toHaveURL(`${app}/studio`);
  return { context, page };
}
