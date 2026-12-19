import { defineConfig } from '@playwright/test';
import orbit from './playwright.config';

// Opt-in studies with their own sampling windows, independent of the fixed orbit.
export default defineConfig({ ...orbit, testMatch: '**/*.study.spec.ts' });
