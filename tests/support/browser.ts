import type { Page } from '@playwright/test';

/** The engine of this page: WebKit stands for Safari (PW_BROWSER=webkit). */
export const isWebKit = (page: Page) => page.context().browser()?.browserType().name() === 'webkit';

/**
 * One step forward or back in the page's focus order. Safari's Tab stops only at form fields by default; Option+Tab
 * goes to every link and button there, in the same order as Tab in Chromium.
 */
export const pressTab = (page: Page, { back = false } = {}) => page.keyboard.press(`${isWebKit(page) ? 'Alt+' : ''}${back ? 'Shift+' : ''}Tab`);

/** Per page: Next.js prefetches started and not answered yet, and whether another document is being loaded over it. */
const prefetches = new WeakMap<Page, { waiting: Set<string>; leaving: boolean }>();

/** WebKit only: the page itself reports its prefetches, because Playwright does not show a fetch cancelled while it waited in line. */
async function recordPrefetches(page: Page) {
  const state = { waiting: new Set<string>(), leaving: false };
  prefetches.set(page, state);
  page.on('request', (request) => { if (request.isNavigationRequest()) state.leaving = true; });
  page.on('domcontentloaded', () => { state.leaving = false; });
  await page.exposeFunction('testPrefetch', (address: string, answered: boolean) => { if (answered) state.waiting.delete(address); else state.waiting.add(address); });
  await page.addInitScript(() => {
    const report = (window as unknown as { testPrefetch: (address: string, answered: boolean) => void }).testPrefetch;
    const real = window.fetch;
    window.fetch = (input, init) => {
      if (new Headers(init?.headers).get('next-router-prefetch') !== '1') return real(input, init);
      const address = new URL(input instanceof Request ? input.url : input, location.href).href;
      report(address, false); // first: a page that is being left refuses the fetch at once
      const answer = real(input, init);
      answer.then(() => report(address, true), () => {});
      return answer;
    };
  });
}

/**
 * Records the page's uncaught errors; call it before the page's first address. WebKit also reports a fetch cancelled by
 * leaving the page, as “due to access control checks”. Such a report is left out only when it is shown to be a cancelled
 * Next.js prefetch: the page started a prefetch of exactly that address, it was not answered, and the page is being
 * left at that moment (a new document was requested and has not taken over yet). Returns a function that stops recording.
 */
export async function watchPageErrors(page: Page, errors: string[]) {
  if (isWebKit(page) && !prefetches.has(page)) await recordPrefetches(page);
  const onError = (error: Error) => {
    // Playwright splits WebKit's text at the first colon: name “Fetch API cannot load http”, message “/host/path…”.
    const address = /^Fetch API cannot load (https?:\/\/\S+) due to access control checks\.$/.exec(`${error.name}:/${error.message}`)?.[1];
    const state = prefetches.get(page);
    if (address && state?.leaving && state.waiting.has(address)) return;
    errors.push(`${page.url()} ${error.message}`);
  };
  page.on('pageerror', onError);
  return () => { page.off('pageerror', onError); };
}
