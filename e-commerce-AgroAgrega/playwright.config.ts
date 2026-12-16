import { defineConfig } from 'playwright/test';

const baseURL = 'http://localhost:4200';

export default defineConfig({
  testDir: './e2e',
  outputDir: 'temp/playwright',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL },
  webServer: {
    command: 'npm start -- --configuration e2e --port 4200',
    url: baseURL,
    timeout: 180_000,
  },
});
