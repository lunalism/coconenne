import { defineConfig } from '@playwright/test';
import { noAnalytics, noOutside } from './tests/support/no-outside.mjs';

// Visual review captures (session 47). Not part of `pnpm test:browser`: run with
//   pnpm exec playwright test -c playwright.review.config.ts
// Screenshots go to review-shots/ (git-ignored, never cleared by the browser suite). All data is synthetic and
// labelled TEST ONLY; the app talks only to the local Supabase mock. REVIEW_REUSE=1 reuses already running
// servers (e.g. `next dev` on 3277 and the mock on 54329) instead of starting `pnpm start`.
Object.assign(process.env, noAnalytics);
const reuse = process.env.REVIEW_REUSE === '1';

// Browser (session 51): headless by default with Playwright's bundled chromium-headless-shell, which is not a macOS app
// bundle and so never puts Chrome icons in the Dock. PW_CHANNEL=chrome opts into the installed Google Chrome (e.g.
// with PW_HEADED=1 for a visible run). Tests never attach to or close the owner's own Chrome.
const channel = process.env.PW_CHANNEL || undefined;
const headless = process.env.PW_HEADED !== '1';

export default defineConfig({
  testDir: './tests/review',
  testMatch: '**/*.review.ts',
  workers: 1,
  timeout: 600_000,
  outputDir: 'test-results/review',
  use: { baseURL: 'http://127.0.0.1:3277', channel, headless, actionTimeout: 45_000, launchOptions: { proxy: noOutside } },
  webServer: [
    { command: 'node tests/support/mock-supabase.mjs', url: 'http://127.0.0.1:54329/health', reuseExistingServer: reuse },
    {
      command: 'pnpm start --port 3277',
      url: 'http://127.0.0.1:3277',
      reuseExistingServer: reuse,
      env: {
        COCONENNE_DEMO: '0', SUPABASE_URL: 'http://127.0.0.1:54329', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock',
        SUPABASE_SECRET_KEY: 'sb_secret_mock', COCONENNE_SITE_URL: 'http://127.0.0.1:3277',
      },
    },
  ],
});
