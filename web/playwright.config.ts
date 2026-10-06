import { defineConfig } from '@playwright/test';
const testPort = Number(process.env.CURRENCYAI_TEST_PORT || 3000);
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: 'http://localhost:' + testPort,
    headless: true,
    channel: 'chromium',
    launchOptions: { args: ['--use-fake-device-for-media-stream'] },
  },
  webServer: {
    command: 'npm run dev -- --port ' + testPort,
    url: 'http://localhost:' + testPort,
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
  reporter: 'list',
});
