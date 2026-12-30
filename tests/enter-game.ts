import type { Page } from '@playwright/test';

/** The game that is there to be played while a save loads. */
export const loadingGame = (page: Page) => page.frameLocator('.cover iframe');

export async function enterGame(page: Page, resume = false) {
  await page.getByRole('button', { name: resume ? 'Continue' : 'New game', exact: true }).click();
  await enterLoaded(page, resume);
}

/** They wake up on their back. The mouse has the view already, so this takes the key. */
export async function skipOpening(page: Page) {
  const skip = page.getByRole('button', { name: 'Skip opening' });
  await skip.waitFor({ timeout: 60000 });
  await page.keyboard.press('Enter');
  await skip.waitFor({ state: 'detached' });
}

/** What was chosen on the title is loading. A save waits for a press, and a new game goes on. */
export async function enterLoaded(page: Page, resume = false) {
  if (resume) {
    await loadingGame(page).getByRole('button', { name: 'Your save is ready' }).waitFor();
    await page.keyboard.press('Enter');
  } else await skipOpening(page);
  for (const above of ['.title-screen', '.cover'])
    await page.locator(above).waitFor({ state: 'detached' });
}

/** Exercise a field overlay from the same saved preference a player uses. */
export async function enableOverlay(page: Page, name: 'Control hints' | 'Captions for sounds') {
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const option = page.getByRole('checkbox', { name, exact: true });
  await option.check();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
}
