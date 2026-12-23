import type { Page } from '@playwright/test';

export async function enterGame(page: Page, resume = false) {
  await page.getByRole('button', { name: resume ? 'Continue' : 'New game', exact: true }).click();
  if (!resume) await page.getByRole('button', { name: 'Skip opening' }).click();
  await page.locator('.title-screen').waitFor({ state: 'detached' });
}

/** Exercise a field overlay from the same saved preference a player uses. */
export async function enableOverlay(
  page: Page,
  name: 'Control hints' | 'Captions and notices during play' | 'Show investigation during play',
) {
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const option = page.getByRole('checkbox', { name, exact: true });
  await option.check();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
}
