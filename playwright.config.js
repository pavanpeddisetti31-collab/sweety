import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: false,
  workers: 1,
  timeout: 45000,
  reporter: [['list']],
  outputDir: 'playwright-artifacts',
  use: {
    baseURL: process.env.PREVIEW_URL || 'http://127.0.0.1:3001',
    browserName: 'chromium',
    channel: process.env.CI ? undefined : 'chrome',
    viewport: { width: 1440, height: 1000 },
    trace: 'retain-on-failure',
  },
  webServer: process.env.PREVIEW_URL
    ? undefined
    : {
        command: 'npm start',
        url: 'http://127.0.0.1:3001/api/health',
        reuseExistingServer: !process.env.CI,
        timeout: 60000,
      },
});
