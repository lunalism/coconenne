import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

const demoDir = process.env.COCONENNE_TEST_DEMO_DIR ?? mkdtempSync(join(tmpdir(), 'coconenne-browser-'));

process.env.COCONENNE_TEST_DEMO_DIR = demoDir;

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
  use: { baseURL: 'http://127.0.0.1:3275', browserName, channel: browserName === 'chromium' ? channel : undefined, headless },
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
        // TEST ONLY: visitor analytics on, against the mock's Umami stand-in (real tracker, local endpoints).
        COCONENNE_ANALYTICS_TRACKING: '1', UMAMI_SCRIPT_URL: 'http://127.0.0.1:54329/umami/script.js', UMAMI_HOST_URL: 'http://127.0.0.1:54329/umami',
        UMAMI_WEBSITE_ID: '4b7d2f1e-1c2b-4a5d-9e8f-0a1b2c3d4e5f', UMAMI_API_URL: 'http://127.0.0.1:54329/umami/v1', UMAMI_API_KEY: 'umami_test_key_0123456789',
        // TEST ONLY: operator notifications go to the mock's Telegram stand-in (loopback), never to Telegram.
        // Synthetic token and chat id; a 1 s timeout so the slow-answer case finishes quickly.
        TELEGRAM_BOT_TOKEN: '123456789:TEST_ONLY_not_a_real_bot_token_abcdef', TELEGRAM_CHAT_ID: '100000001',
        COCONENNE_TELEGRAM_TEST_API: 'http://127.0.0.1:54329/telegram', COCONENNE_TELEGRAM_TEST_TIMEOUT_MS: '1000',
      },
      url: 'http://127.0.0.1:3277',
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
  ],
});
