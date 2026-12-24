import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// In Claude Code cloud containers a matching Chromium is pre-installed here.
// CI installs its own browser with `npx playwright install --with-deps chromium`.
const preinstalledChromium = '/opt/pw-browsers/chromium';
const executablePath =
  process.env['PLAYWRIGHT_CHROMIUM_PATH'] ??
  (!process.env['CI'] && existsSync(preinstalledChromium) ? preinstalledChromium : undefined);

const chrome = {
  ...devices['Desktop Chrome'],
  launchOptions: {
    ...(executablePath ? { executablePath } : {}),
    // Software WebGL so the smoke test runs on machines without a GPU.
    args: [
      '--enable-unsafe-swiftshader',
      '--use-angle=swiftshader',
      // No test runs for long enough to win back the time it takes to compile this twice.
      '--js-flags=--no-wasm-tier-up',
    ],
  },
};

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  // The longest test takes under a minute. Nothing may raise this: a test that needs longer is
  // drawing a picture that it does not read (tests/e2e/play.ts), or is more than one test.
  timeout: 90_000,
  expect: { timeout: process.env['CI'] ? 30_000 : 5_000 },
  reporter: process.env['CI'] ? [['github'], ['list']] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'off',
  },
  // The longest tests start first, so that none of them is left over at the end of a run.
  projects: [
    { name: 'long', grep: /@long/, use: chrome },
    { name: 'chromium', grepInvert: /@long/, use: chrome },
  ],
  webServer: {
    // CI builds in an earlier step; locally, build first so tests run against production output.
    command: process.env['CI'] ? 'npm run preview' : 'npm run build && npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});
