import { defineConfig, devices } from '@playwright/test';

import { environment } from './src/environments/environment';

const devApiUrl = process.env['FFHL_DEV_API_URL'];
const devUiPort = process.env['FFHL_DEV_UI_PORT'] ?? '4200';
const baseURL = `http://localhost:${process.env['CI'] ? '4200' : devUiPort}`;

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
// import dotenv from 'dotenv';
// import path from 'path';
// dotenv.config({ path: path.resolve(__dirname, '.env') });

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: './e2e',
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env['CI'],
  /* Retry on CI only */
  retries: process.env['CI'] ? 2 : 0,
  /* Opt out of parallel tests on CI. */
  workers: process.env['CI'] ? 1 : undefined,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: process.env['CI']
    ? [['html', { open: 'never' }], ['list']]
    : 'html',
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL,

    /* CI uses route-mocked API responses, so service workers must stay out of the way. */
    serviceWorkers: process.env['CI'] ? 'block' : 'allow',

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',
  },

  /* In CI: serve the production build; locally: run Angular dev server */
  webServer: process.env['CI']
    ? {
        command: 'npx serve dist/fantrax-stats-parser-ui/browser -s -l 4200',
        url: baseURL,
        reuseExistingServer: false,
        timeout: 30000,
      }
    : {
        command: 'npm start -- --define "$FFHL_DEV_API_DEFINE"',
        env: {
          PORT: devUiPort,
          FFHL_DEV_API_DEFINE: `FFHL_DEV_API_URL=${JSON.stringify(devApiUrl ?? environment.apiUrl)}`,
        },
        url: baseURL,
        reuseExistingServer: !devApiUrl,
        timeout: 120000,
      },

  /* Configure Playwright for Chromium only */
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
