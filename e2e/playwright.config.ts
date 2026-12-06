import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: ['**/laciloka.spec.ts'],
  timeout: 60_000,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:4189',
    viewport: { width: 390, height: 844 },
    headless: true,
  },
  webServer: {
    command: 'node serve-dist.js',
    url: 'http://127.0.0.1:4189',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
