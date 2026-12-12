import { defineConfig } from '@playwright/test';

// Visual review captures (session 47). Not part of `pnpm test:browser`: run with
//   pnpm exec playwright test -c playwright.review.config.ts
// Screenshots go to review-shots/ (git-ignored, never cleared by the browser suite). All data is synthetic and
// labelled TEST ONLY; the app talks only to the local Supabase mock. REVIEW_REUSE=1 reuses already running
// servers (e.g. `next dev` on 3277 and the mock on 54329) instead of starting `pnpm start`.
const reuse = process.env.REVIEW_REUSE === '1';

export default defineConfig({
  testDir: './tests/review',
  testMatch: '**/*.review.ts',
  workers: 1,
  timeout: 600_000,
  outputDir: 'test-results/review',
  use: { baseURL: 'http://127.0.0.1:3277', channel: 'chrome', actionTimeout: 45_000 },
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
