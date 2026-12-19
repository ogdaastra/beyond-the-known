import { defineConfig } from '@playwright/test';
import smoke from '../../playwright.config';

// Explicit opt-in only. Never start the Vite preview for an Azure check.
export default defineConfig({
  ...smoke,
  webServer: [],
  testDir: '..',
  testMatch: ['**/live/deployed.spec.ts', '**/e2e/*.spec.ts'],
  outputDir: '../../test-results/live',
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    ...smoke.use,
    baseURL: 'https://zealous-ground-02a972e10.6.azurestaticapps.net',
    viewport: { width: 640, height: 360 },
  },
});
