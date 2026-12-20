import { defineConfig } from '@playwright/test';
import smoke from '../../playwright.config';

// A continuous swim takes over a minute even at real time. Keep it separate
// from the short per-PR checks, with the same build and browser settings.
export default defineConfig({
  ...smoke,
  testDir: '.',
  workers: 1,
  timeout: 540_000,
  retries: 0,
});
