import type { Page } from '@playwright/test';

export async function enterGame(page: Page, resume = false) {
  await page.getByRole('button', { name: resume ? 'Continue' : 'New game', exact: true }).click();
  await page.locator('.title-screen').waitFor({ state: 'detached' });
}
