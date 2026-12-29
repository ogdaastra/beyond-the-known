import { expect, test, type Page } from './play';
import type { DivingBell } from '../../src/expedition/bell/diving-bell';
import { drawLess, enter, face, look, prompt, type Host as Plain } from './field';

type Host = Plain & { __BTK__?: { bell?: DivingBell } };

const deep = (page: Page) =>
  page.evaluate(() => (window as Host).__BTK__?.render.camera.position.y ?? 0);
/** Puts out this much cable at once. The winch itself is in tests/integration/bell.test.ts. */
const lower = (page: Page, metres: number) =>
  page.evaluate((metres) => {
    const hang = (window as Host).__BTK__?.bell?.hang;
    if (hang) [hang.out, hang.speed, hang.lever] = [metres, 0, 0];
  }, metres);

test('a glass ball goes down on its cable, what is down there is scanned from it, and it comes up again', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enter(page);
  await drawLess(page);
  await face(page, [-576, 1.8, 188.8], [-576, 3, 192]);
  await expect(prompt(page)).toContainText('Climb into the bell');
  await page.keyboard.press('e');
  const helm = page.locator('.helm-prompt:visible');
  await expect(helm).toContainText('Climb out');
  await expect(helm).toContainText('hold your breath');

  // One push on the lever is enough.
  await page.keyboard.down('w');
  await page.waitForFunction(() => (window as Host).__BTK__?.bell?.hang.lever === 1);
  await page.keyboard.up('w');
  await expect.poll(() => deep(page)).toBeLessThan(-6);

  for (const [id, metres] of [
    ['flue_first_eggs', 261],
    ['flue_lost_lamps', 507],
  ] as const) {
    await lower(page, metres);
    const at = await page.evaluate((id) => {
      const game = (window as Host).__BTK__;
      // Nobody comes for them while they look round here.
      game?.bell?.brooder.reset();
      return game?.content.bundle.discoveries.find((find) => find.id === id)?.location?.position;
    }, id);
    if (!at) throw new Error('No ' + id);
    await expect.poll(() => deep(page)).toBeLessThan(5 - metres);
    await look(page, at);
    await page.keyboard.down('q');
    await page.waitForFunction(
      (id) =>
        (window as Host).__BTK__?.discovery.recordedDiscoveries().some((r) => r.discovery === id),
      id,
    );
    await page.keyboard.up('q');
  }

  await lower(page, 9);
  await page.keyboard.down('s');
  await page.waitForFunction(() => (window as Host).__BTK__?.bell?.hang.lever === -1);
  await page.keyboard.up('s');
  await expect(helm).toContainText('Climb out');
  await page.keyboard.press('e');
  await expect(prompt(page)).toContainText('Climb into the bell');
  expect(await deep(page)).toBeGreaterThan(3);
});
