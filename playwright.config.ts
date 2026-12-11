import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

const demoDir = process.env.COCONENNE_TEST_DEMO_DIR ?? mkdtempSync(join(tmpdir(), 'coconenne-browser-'));

process.env.COCONENNE_TEST_DEMO_DIR = demoDir;

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:3275', channel: 'chrome' },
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
      },
      url: 'http://127.0.0.1:3277',
    },
  ],
});
