import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests of every action in docs/user-actions.md.
 * They run against the dev server and the real Supabase project, create their own
 * data (names start with "E2E-") and delete it again when they finish.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    locale: 'he-IL',
    timezoneId: 'Asia/Jerusalem',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    // Safari's engine (WebKit) on the narrowest common screen. WebKit runs the whole suite very slowly
    // under Playwright, so here only the scrolling, dialog and gallery tests run.
    { name: 'iphone', use: { ...devices['iPhone SE'] }, timeout: 180_000, grep: /1\. general|gallery|no uncaught/ },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
  },
});
