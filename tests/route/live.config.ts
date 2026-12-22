import { defineConfig } from '@playwright/test';
import route from './playwright.config';

// Plays the unchanged journeys against the live site instead of a local build.
export default defineConfig({
  ...route,
  webServer: [],
  outputDir: '../../test-results/live-route',
  use: {
    ...route.use,
    baseURL: process.env['LIVE_URL'] ?? 'https://beyond-the-known-smoky.vercel.app',
  },
});
