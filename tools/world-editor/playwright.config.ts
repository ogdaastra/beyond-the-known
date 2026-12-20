import { defineConfig } from '@playwright/test';
import defaults from '../../playwright.config';

// The editor uses the development server. Production only ships the game.
const baseURL = 'http://127.0.0.1:5176';
export default defineConfig({
  ...defaults,
  testDir: '.',
  testMatch: 'editor.spec.ts',
  use: { ...defaults.use, baseURL },
  webServer: {
    cwd: '../..',
    command: 'npm run dev -- --host 127.0.0.1 --port 5176',
    url: baseURL + '/tools/world-editor/',
  },
});
