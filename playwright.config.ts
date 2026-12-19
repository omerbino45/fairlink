import { defineConfig, devices } from '@playwright/test';

/**
 * ALL=1 runs every test on every device. Without it the iPhone, the iPad and the desktop run only what differs on them.
 * @phone and @wide mark what exists only there: a panel comes from the bottom edge on a phone, and stands in the middle of a wide screen.
 */
const only = (tags: RegExp, never: RegExp) => (process.env.ALL ? { grepInvert: never } : { grep: tags, grepInvert: never });

/**
 * End-to-end tests of the whole app, against the local Supabase (npx supabase start). They never touch the live project:
 * e2e/helpers.ts refuses to run when .env.local points anywhere else.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 4, // files run side by side; the tests inside a file run in order
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5180',
    locale: 'he-IL',
    timezoneId: 'Asia/Jerusalem',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] }, grepInvert: /@wide/ },
    // Safari's engine on the narrowest common screen: the layout and what is dragged
    { name: 'iphone', use: { ...devices['iPhone SE'] }, ...only(/@layout|@touch/, /@wide/) },
    { name: 'ipad', timeout: 120_000, // long stories with three windows run about four times slower in Playwright's iPad Safari
     use: { ...devices['iPad (gen 7)'] }, ...only(/@layout|@touch|@wide/, /@phone/) },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } }, ...only(/@layout|@main|@wide/, /@touch/) },
  ],
  webServer: { command: 'npx vite --port 5180 --strictPort', url: 'http://localhost:5180', reuseExistingServer: true },
});
