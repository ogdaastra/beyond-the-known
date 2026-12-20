import { defineConfig } from '@playwright/test';
import deployed from '../live/playwright.config';
import orbit from './playwright.config';

// Opt-in studies with their own sampling windows, independent of the fixed orbit.
// Explicitly skip the local server for post-deploy checks. A stale deployment
// must report its own build, even when a local preview is running.
const live = process.env['BTK_LIVE'] === '1';
export default defineConfig({
  ...orbit,
  testMatch: '**/*.study.spec.ts',
  ...(live
    ? { webServer: [], use: { ...orbit.use, ...deployed.use }, expect: deployed.expect }
    : {}),
});
