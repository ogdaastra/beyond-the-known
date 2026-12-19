import { defineConfig } from '@playwright/test';
import smoke from '../../playwright.config';

export default defineConfig({
  ...smoke,
  testDir: '.',
  testMatch: ['path.spec.ts', 'assets.spec.ts'],
  workers: 1,
  retries: 0,
  timeout: 180_000,
  webServer: {
    command: 'npm run preview',
    cwd: process.cwd(),
    url: 'http://localhost:4173',
  },
});
