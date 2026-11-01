import { defineConfig, devices } from '@playwright/test';

/**
 * Browser checks of the catalog (spec p1/11, Catalog v0; Q18): every story under the shell CSP
 * with Trusted Types, axe on every story, visual snapshots of the token sheet and the five
 * blocks in both themes. Runs against the built harness (`pnpm run test:browser`), in the
 * pinned Playwright image on kn-runner, where the baselines were made.
 */
export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  forbidOnly: process.env.CI === 'true',
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  timeout: 60_000,
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.001, animations: 'disabled' },
  },
  use: {
    baseURL: 'http://127.0.0.1:4400',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1024, height: 768 } } }],
  webServer: {
    command: 'pnpm exec vite preview --config harness/vite.config.ts --host 127.0.0.1',
    url: 'http://127.0.0.1:4400/',
    reuseExistingServer: process.env.CI !== 'true',
    timeout: 60_000,
  },
});
