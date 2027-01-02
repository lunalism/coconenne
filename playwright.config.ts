import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';
import { noAnalytics, noOutside } from './tests/support/no-outside.mjs';

// The preserved own shop is tested as COCONENNE_SALES_MODE=commerce on every server below, except 3282 to 3284, which sell on
// outside platforms (tests/external.spec.ts). 3284 has the switches for earlier members turned back on.
process.env.COCONENNE_SALES_MODE = 'commerce';
Object.assign(process.env, noAnalytics);

const demoDir = process.env.COCONENNE_TEST_DEMO_DIR ?? mkdtempSync(join(tmpdir(), 'coconenne-browser-'));

process.env.COCONENNE_TEST_DEMO_DIR = demoDir;

// English free workbook local review (tests/i18n.spec.ts I15): taken out of the inherited environment so that only
// the 3279 preview server receives it; every other server keeps review access off. The test reads the flag below.
const koreanFreeReview = { file: process.env.COCONENNE_KOREAN_FREE_REVIEW_FILE ?? '', pages: process.env.COCONENNE_KOREAN_FREE_REVIEW_PAGES ?? '' };
delete process.env.COCONENNE_KOREAN_FREE_REVIEW_FILE;
delete process.env.COCONENNE_KOREAN_FREE_REVIEW_PAGES;
// Workers load this file again without the variables: keep the flag (and, for the Storage upload test I17, the two
// paths under other names that no server reads) the runner set.
if (koreanFreeReview.file && koreanFreeReview.pages) {
  process.env.COCONENNE_TEST_KOREAN_FREE_REVIEW = '1';
  process.env.COCONENNE_TEST_KOREAN_FREE_FILE = koreanFreeReview.file;
  process.env.COCONENNE_TEST_KOREAN_FREE_PAGES = koreanFreeReview.pages;
}

// Browser (session 51): headless by default with Playwright's bundled chromium-headless-shell, which is not a macOS app
// bundle and so never puts Chrome icons in the Dock. PW_CHANNEL=chrome opts into the installed Google Chrome (e.g.
// with PW_HEADED=1 for a visible run). Tests never attach to or close the owner's own Chrome.
const channel = process.env.PW_CHANNEL || undefined;
const headless = process.env.PW_HEADED !== '1';
// PW_BROWSER=webkit (session 54) runs the same tests in Playwright's bundled WebKit (Safari's engine), headless; the
// default stays chromium. Used for the layout checks the owner asked to see in both engines.
const browserName = process.env.PW_BROWSER === 'webkit' ? 'webkit' : process.env.PW_BROWSER === 'firefox' ? 'firefox' : 'chromium';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:3275', browserName, channel: browserName === 'chromium' ? channel : undefined, headless, launchOptions: { proxy: noOutside } },
  webServer: [
    // Opt-in local demo (synthetic identities + SQLite).
    {
      command: 'pnpm start --port 3275',
      env: { COCONENNE_DEMO: '1', COCONENNE_DEMO_DIR: demoDir },
      url: 'http://127.0.0.1:3275',
    },
    // Production mode without Supabase credentials: must fail closed, never fall back to the demo.
    {
      command: 'pnpm start --port 3276',
      env: { COCONENNE_DEMO: '0', SUPABASE_URL: '', SUPABASE_PUBLISHABLE_KEY: '', SUPABASE_SECRET_KEY: '', COCONENNE_SITE_URL: '' },
      url: 'http://127.0.0.1:3276',
    },
    // Local Supabase Auth/PostgREST HTTP mock (tests/support/mock-supabase.mjs); no real provider.
    {
      command: 'node tests/support/mock-supabase.mjs',
      url: 'http://127.0.0.1:54329/health',
    },
    {
      command: 'pnpm start --port 3277',
      env: {
        COCONENNE_DEMO: '0', SUPABASE_URL: 'http://127.0.0.1:54329', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock',
        SUPABASE_SECRET_KEY: 'sb_secret_mock', COCONENNE_SITE_URL: 'http://127.0.0.1:3277',
        // TEST ONLY: stands in for the public storage URL of the free workbook.
        COCONENNE_FREE_WORKBOOK_URL: 'http://127.0.0.1:54329/free/test-free-workbook.pdf',
        // TEST ONLY: the English free workbook published in the mock's public Storage (tests/i18n.spec.ts I17; objects
        // exist only after scripts/korean-free-upload.mjs uploads them there). Production-like: no review paths.
        COCONENNE_KOREAN_FREE_URL: 'http://127.0.0.1:54329/storage/v1/object/public/free-workbooks/korean-handwriting-en/v1.1/COCONENNE_Korean_Handwriting_00_Free_v1.1.pdf',
        COCONENNE_KOREAN_FREE_PAGES_URL: 'http://127.0.0.1:54329/storage/v1/object/public/free-workbook-pages/korean-handwriting-en/v1.1/',
        // TEST ONLY: visitor analytics on, against the mock's Umami stand-in (real tracker, local endpoints).
        COCONENNE_ANALYTICS_TRACKING: '1', UMAMI_SCRIPT_URL: 'http://127.0.0.1:54329/umami/script.js', UMAMI_HOST_URL: 'http://127.0.0.1:54329/umami',
        UMAMI_WEBSITE_ID: '4b7d2f1e-1c2b-4a5d-9e8f-0a1b2c3d4e5f', UMAMI_API_URL: 'http://127.0.0.1:54329/umami/v1', UMAMI_API_KEY: 'umami_test_key_0123456789',
        // TEST ONLY: account closure on in this deployment; the mock database has its own switch (off until a test turns it on).
        COCONENNE_ACCOUNT_CLOSURE: 'enabled',
        // TEST ONLY: operator notifications go to the mock's Telegram stand-in (loopback), never to Telegram.
        // Synthetic token and chat id; a 1 s timeout so the slow-answer case finishes quickly.
        TELEGRAM_BOT_TOKEN: '123456789:TEST_ONLY_not_a_real_bot_token_abcdef', TELEGRAM_CHAT_ID: '100000001',
        COCONENNE_TELEGRAM_TEST_API: 'http://127.0.0.1:54329/telegram', COCONENNE_TELEGRAM_TEST_TIMEOUT_MS: '1000',
      },
      url: 'http://127.0.0.1:3277',
    },
    // i18n Phase 1 preview: English and Japanese enabled (COCONENNE_PREVIEW_LOCALES), against the same mock.
    {
      command: 'pnpm start --port 3279',
      env: {
        COCONENNE_DEMO: '0', SUPABASE_URL: 'http://127.0.0.1:54329', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock',
        SUPABASE_SECRET_KEY: 'sb_secret_mock', COCONENNE_SITE_URL: 'http://127.0.0.1:3279',
        COCONENNE_FREE_WORKBOOK_URL: 'http://127.0.0.1:54329/free/test-free-workbook.pdf',
        COCONENNE_PREVIEW_LOCALES: 'en,ja',
        // Local review of the English free workbook (tests/i18n.spec.ts I15): only when the developer's environment
        // names the owner's PDF and its rendered pages (never in the repository). Unset means off, and I15 is skipped.
        COCONENNE_KOREAN_FREE_REVIEW_FILE: koreanFreeReview.file,
        COCONENNE_KOREAN_FREE_REVIEW_PAGES: koreanFreeReview.pages,
      },
      url: 'http://127.0.0.1:3279',
    },
    // SEO Phase 2 (DEC-087): the local indexing simulation (COCONENNE_SEO_SIMULATE_INDEXING, refused on any Vercel
    // deployment), production-like otherwise, against the same mock. Shows what pages, robots.txt and sitemaps would say.
    {
      command: 'pnpm start --port 3281',
      env: {
        COCONENNE_DEMO: '0', SUPABASE_URL: 'http://127.0.0.1:54329', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock',
        SUPABASE_SECRET_KEY: 'sb_secret_mock', COCONENNE_SITE_URL: 'http://127.0.0.1:3281',
        COCONENNE_FREE_WORKBOOK_URL: 'http://127.0.0.1:54329/free/test-free-workbook.pdf',
        // TEST ONLY: the English free workbook counts as published (mock Storage addresses; nothing is fetched from them here).
        COCONENNE_KOREAN_FREE_URL: 'http://127.0.0.1:54329/storage/v1/object/public/free-workbooks/korean-handwriting-en/v1.1/COCONENNE_Korean_Handwriting_00_Free_v1.1.pdf',
        COCONENNE_KOREAN_FREE_PAGES_URL: 'http://127.0.0.1:54329/storage/v1/object/public/free-workbook-pages/korean-handwriting-en/v1.1/',
        COCONENNE_SEO_SIMULATE_INDEXING: '1',
      },
      url: 'http://127.0.0.1:3281',
    },
    // Production mode in Umami Hobby (dashboard) mode: real Studio auth against the mock, no reader key.
    // UMAMI_API_URL points at the mock so any accidental API read would be recorded; UMAMI_SCRIPT_URL is
    // deliberately missing to show a "missing" setting. Tracking is off.
    {
      command: 'pnpm start --port 3278',
      env: {
        COCONENNE_DEMO: '0', SUPABASE_URL: 'http://127.0.0.1:54329', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock',
        SUPABASE_SECRET_KEY: 'sb_secret_mock', COCONENNE_SITE_URL: 'http://127.0.0.1:3278',
        UMAMI_WEBSITE_ID: '4b7d2f1e-1c2b-4a5d-9e8f-0a1b2c3d4e5f', UMAMI_API_URL: 'http://127.0.0.1:54329/umami/v1',
        UMAMI_DASHBOARD_URL: 'https://cloud.umami.is/analytics/us/websites/4b7d2f1e-1c2b-4a5d-9e8f-0a1b2c3d4e5f',
      },
      url: 'http://127.0.0.1:3278',
    },
    // Outside sales against the same mock (its addresses are made up; the server is told not to look at them).
    {
      command: 'pnpm start --port 3282',
      env: {
        COCONENNE_SALES_MODE: 'external', COCONENNE_OFFER_CHECK: 'off', COCONENNE_DEMO: '0', SUPABASE_URL: 'http://127.0.0.1:54329', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock',
        SUPABASE_SECRET_KEY: 'sb_secret_mock', COCONENNE_SITE_URL: 'http://127.0.0.1:3282', COCONENNE_ACCOUNT_CLOSURE: 'enabled',
        COCONENNE_FREE_WORKBOOK_URL: 'http://127.0.0.1:54329/free/test-free-workbook.pdf',
        COCONENNE_KOREAN_FREE_URL: 'http://127.0.0.1:54329/storage/v1/object/public/free-workbooks/korean-handwriting-en/v1.1/COCONENNE_Korean_Handwriting_00_Free_v1.1.pdf',
        COCONENNE_KOREAN_FREE_PAGES_URL: 'http://127.0.0.1:54329/storage/v1/object/public/free-workbook-pages/korean-handwriting-en/v1.1/',
        // TEST ONLY: card payment settings are present and must do nothing here.
        PADDLE_CHECKOUT_ENABLED: 'true', PADDLE_ENVIRONMENT: 'sandbox',
      },
      url: 'http://127.0.0.1:3282',
    },
    // Outside sales with everything for earlier members and orders switched back on (COCONENNE_SWITCHES).
    {
      command: 'pnpm start --port 3284',
      env: {
        COCONENNE_SALES_MODE: 'external', COCONENNE_SWITCHES: 'member_login=on,library=on,refunds=on,closure=on,shop_studio=on', COCONENNE_OFFER_CHECK: 'off', COCONENNE_DEMO: '0',
        SUPABASE_URL: 'http://127.0.0.1:54329', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock', SUPABASE_SECRET_KEY: 'sb_secret_mock', COCONENNE_SITE_URL: 'http://127.0.0.1:3284', COCONENNE_ACCOUNT_CLOSURE: 'enabled',
      },
      url: 'http://127.0.0.1:3284',
    },
    // A hosting test: outside sales, no database at all, as an open test deployment (lib/site/environment.ts: SITE_ID).
    {
      command: 'pnpm start --port 3283',
      env: { COCONENNE_SALES_MODE: 'external', COCONENNE_DEMO: '1', SITE_ID: 'test-only', SUPABASE_URL: '', SUPABASE_PUBLISHABLE_KEY: '', SUPABASE_SECRET_KEY: '', COCONENNE_SITE_URL: '',
        COCONENNE_PUBLIC_LOCALES: 'en,ja', COCONENNE_PREVIEW_LOCALES: 'ja', COCONENNE_SEARCH_INDEXING: 'enabled', COCONENNE_FREE_WORKBOOK_URL: 'http://127.0.0.1:54329/free/test-free-workbook.pdf' },
      url: 'http://127.0.0.1:3283',
    },
    // The site as it runs on Netlify: visitors get stored pages (COCONENNE_PAGE_CACHE), texts come from Studio (tests/content.spec.ts).
    {
      command: 'pnpm start --port 3285',
      env: { COCONENNE_SALES_MODE: 'external', COCONENNE_PAGE_CACHE: 'on', COCONENNE_OFFER_CHECK: 'off', COCONENNE_DEMO: '0', SUPABASE_URL: 'http://127.0.0.1:54329', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock',
        SUPABASE_SECRET_KEY: 'sb_secret_mock', COCONENNE_SITE_URL: 'http://127.0.0.1:3285', COCONENNE_FREE_WORKBOOK_URL: 'http://127.0.0.1:54329/free/test-free-workbook.pdf' },
      url: 'http://127.0.0.1:3285',
    },
    // The same with search decided by Studio (tests/search.spec.ts): the local simulation follows the stored setting, as the real site does.
    {
      command: 'pnpm start --port 3286',
      env: { COCONENNE_SALES_MODE: 'external', COCONENNE_PAGE_CACHE: 'on', COCONENNE_SEO_SIMULATE_INDEXING: 'settings', COCONENNE_OFFER_CHECK: 'off', COCONENNE_DEMO: '0', SUPABASE_URL: 'http://127.0.0.1:54329', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock',
        SUPABASE_SECRET_KEY: 'sb_secret_mock', COCONENNE_SITE_URL: 'http://127.0.0.1:3286', COCONENNE_FREE_WORKBOOK_URL: 'http://127.0.0.1:54329/free/test-free-workbook.pdf' },
      url: 'http://127.0.0.1:3286',
    },
    // Three languages open from the start, with a mock of their own: pages made per request (3288; servers of one folder share their
    // stored pages), and stored pages from a host that makes them under their inner address, as Vercel does (3287; tests/inner-address.spec.ts).
    {
      command: 'node tests/support/mock-supabase.mjs',
      env: { MOCK_SUPABASE_PORT: '54330', MOCK_LOCALES: 'en,ja' },
      url: 'http://127.0.0.1:54330/health',
    },
    {
      command: 'pnpm start --port 3288',
      env: { COCONENNE_SALES_MODE: 'external', COCONENNE_OFFER_CHECK: 'off', COCONENNE_DEMO: '0', SUPABASE_URL: 'http://127.0.0.1:54330', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock', SUPABASE_SECRET_KEY: 'sb_secret_mock',
        COCONENNE_SITE_URL: 'http://127.0.0.1:3288', COCONENNE_FREE_WORKBOOK_URL: 'http://127.0.0.1:54329/free/test-free-workbook.pdf' },
      url: 'http://127.0.0.1:3288',
    },
    // TEST ONLY: the same, with visits counted by the collector of that mock (tests/visits.spec.ts).
    {
      command: 'pnpm start --port 3289',
      env: { COCONENNE_SALES_MODE: 'external', COCONENNE_OFFER_CHECK: 'off', COCONENNE_DEMO: '0', SUPABASE_URL: 'http://127.0.0.1:54330', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock', SUPABASE_SECRET_KEY: 'sb_secret_mock',
        COCONENNE_SITE_URL: 'http://127.0.0.1:3289', COCONENNE_FREE_WORKBOOK_URL: 'http://127.0.0.1:54330/free/test-free-workbook.pdf',
        COCONENNE_KOREAN_FREE_URL: 'http://127.0.0.1:54330/storage/v1/object/public/free-workbooks/korean-handwriting-en/v1.1/COCONENNE_Korean_Handwriting_00_Free_v1.1.pdf', COCONENNE_KOREAN_FREE_PAGES_URL: 'http://127.0.0.1:54330/storage/v1/object/public/free-workbook-pages/korean-handwriting-en/v1.1/',
        COCONENNE_ANALYTICS_TRACKING: '1', UMAMI_SCRIPT_URL: 'http://127.0.0.1:54330/umami/script.js', UMAMI_HOST_URL: 'http://127.0.0.1:54330/umami', UMAMI_WEBSITE_ID: '4b7d2f1e-1c2b-4a5d-9e8f-0a1b2c3d4e5f' },
      url: 'http://127.0.0.1:3289',
    },
    {
      command: 'node --disable-warning=ExperimentalWarning tests/support/inner-host.mjs 3287 3288',
      env: { COCONENNE_SALES_MODE: 'external', COCONENNE_PAGE_CACHE: 'on', COCONENNE_OFFER_CHECK: 'off', COCONENNE_DEMO: '0', SUPABASE_URL: 'http://127.0.0.1:54330', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock', SUPABASE_SECRET_KEY: 'sb_secret_mock',
        COCONENNE_SITE_URL: 'http://127.0.0.1:3288', COCONENNE_FREE_WORKBOOK_URL: 'http://127.0.0.1:54329/free/test-free-workbook.pdf', NODE_ENV: 'production' },
      url: 'http://127.0.0.1:3287',
    },
  ],
});
