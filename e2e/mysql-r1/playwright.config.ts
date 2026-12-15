import { defineConfig } from '@playwright/test';
import path from 'node:path';

const { FLOW_ORIGIN, FLOW_STATE, FLOW_CSRF, FLOW_OUTPUT } = process.env;
if (!FLOW_ORIGIN || !/^http:\/\/127\.0\.0\.1:\d+$/.test(FLOW_ORIGIN) ||
    !FLOW_STATE || !FLOW_CSRF || !FLOW_OUTPUT) throw new Error('Run npm run test:historical');

export default defineConfig({
  testDir: '.', workers: 1, retries: 0, timeout: 45_000, expect: { timeout: 10_000 },
  snapshotPathTemplate: path.resolve(__dirname, '../stage0/snapshots/{arg}{ext}'),
  updateSnapshots: 'none',
  outputDir: FLOW_OUTPUT,
  reporter: [['list'], ['json', { outputFile: FLOW_OUTPUT + '/results.json' }]],
  use: { baseURL: FLOW_ORIGIN, channel: 'chrome', storageState: JSON.parse(FLOW_STATE),
    viewport: { width: 1600, height: 1000 }, locale: 'es-UY', timezoneId: 'America/Montevideo',
    screenshot: 'only-on-failure' }
});
