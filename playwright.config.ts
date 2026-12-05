import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests: build the site, serve it with `vite preview`, and drive it
 * in Chromium. Run with `npm run test:e2e`.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  fullyParallel: true,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    trace: 'off',
    acceptDownloads: true,
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/J-Graph/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
