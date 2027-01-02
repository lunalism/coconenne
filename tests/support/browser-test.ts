// Playwright's `test` for every browser spec, with one rule added: a test leaves no window behind. A context made with
// browser.newContext() otherwise stays open, pages and all, until the worker ends; one worker runs a whole shard, and in WebKit
// later tests grew slower with every window left.
import { test as base } from '@playwright/test';
export * from '@playwright/test';

export const test = base.extend<{ nothingLeftOpen: void }>({
  nothingLeftOpen: [async ({ browser }, use) => {
    const before = new Set(browser.contexts());
    await use();
    for (const context of browser.contexts()) if (!before.has(context)) await context.close();
  }, { auto: true }],
});
