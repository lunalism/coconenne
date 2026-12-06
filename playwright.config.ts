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
  webServer: {
    command: 'pnpm start --port 3275',
    env: { COCONENNE_DEMO_DIR: demoDir },
    url: 'http://127.0.0.1:3275',
  },
});
