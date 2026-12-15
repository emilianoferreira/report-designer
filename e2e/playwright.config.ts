import { defineConfig } from '@playwright/test';

const { FLOW_ORIGIN, FLOW_STATE, FLOW_CSRF, FLOW_OUTPUT } = process.env;
if (!FLOW_ORIGIN || !/^http:\/\/127\.0\.0\.1:\d+$/.test(FLOW_ORIGIN) ||
    !FLOW_STATE || !FLOW_CSRF || !FLOW_OUTPUT) throw new Error('Run npm run test:e2e');

export default defineConfig({
  testDir: './tests',
  outputDir: FLOW_OUTPUT,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  use: {
    baseURL: FLOW_ORIGIN,
    channel: 'chrome',
    storageState: JSON.parse(FLOW_STATE),
    viewport: {width: 1600, height: 1000},
    screenshot: 'only-on-failure',
  },
});
