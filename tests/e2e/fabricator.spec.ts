import type { GameServices } from '../../src/contracts';
import { expect, test, type Page } from './play';
import { enter, face, make, menu, outfit, pass, prompt, thing } from './field';

type Host = Window & { __BTK__?: GameServices };

/** Where they stand, which way they look, and whether the mouse turns the view. */
const self = (page: Page) =>
  page.evaluate(() => {
    const { position, rotation } = (window as Host).__BTK__?.render.camera ?? {};
    return { x: position?.x ?? 0, yaw: rotation?.y ?? 0, held: !!document.pointerLockElement };
  });
const front = [27.9, 8.3, 85.2] as const;
const machine = [29.7, 9.4, 85.2] as const;

test('the fabricator holds its hologram out to whoever walks up, who can go on walking', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enter(page);
  await outfit(page, {
    pack: [{ item: 'itm_horn_fibre', count: 4 }],
    handled: ['itm_horn_fibre'],
  });
  await page.mouse.move(640, 360);
  await face(page, [25.4, 8.3, 85.2], [...machine]);
  await pass(page, 0.5);
  await expect(menu(page)).toHaveCount(0);

  // It comes out by itself, and the mouse is a pointer. The game goes on, with the keys.
  await page.keyboard.down('w');
  const sheet = page.getByRole('dialog', { name: 'Fabricator' });
  await expect(sheet).toHaveAttribute('data-stood', '');
  await page.keyboard.up('w');
  const near = await self(page);
  expect(near.held).toBe(false);
  await expect(sheet.locator(':focus')).toHaveCount(0);
  expect(await page.evaluate(() => (window as Host).__BTK__?.clock.paused)).toBe(false);
  await page.keyboard.down('s');
  await expect.poll(async () => (await self(page)).x).toBeLessThan(near.x - 0.15);
  await page.keyboard.up('s');
  await expect(sheet).toBeVisible();

  // A thing is chosen with one click, and made with one more.
  await face(page, [...front], [...machine]);
  for (const name of ['Make', 'Track', 'Close'])
    await expect(sheet.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
  await expect(prompt(page)).toBeHidden();
  await make(page, 'Horn cord');
  // That very thing lies on the plate afterwards, and the drawer has given way to it.
  await page.waitForFunction(
    () => (window as Host).__BTK__?.render.scene.getObjectByName('printed-itm_horn_cord')?.visible,
  );
  await expect(sheet).toHaveAttribute('data-aside', '');
  await (await thing(page, 'Horn cord')).click();
  await expect(sheet).not.toHaveAttribute('data-aside');
  await expect(sheet.getByRole('status')).toContainText('Horn cord made', { timeout: 60000 });

  // Put away by hand, it stays away until they have been somewhere else.
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  await expect.poll(async () => (await self(page)).held).toBe(true);
  await pass(page, 1);
  await expect(menu(page)).toHaveCount(0);
  await expect(prompt(page)).toContainText('Fabricator');
  await face(page, [25.4, 8.3, 85.2], [...machine]);
  await pass(page, 0.3);
  await face(page, [...front], [...machine]);
  await expect(sheet).toHaveAttribute('data-stood', '');

  // Pushed to the edge the pointer turns the view, and whoever looks away has the mouse back.
  const { yaw } = await self(page);
  await page.mouse.move(8, 360, { steps: 5 });
  await expect(menu(page)).toHaveCount(0);
  const turned = await self(page);
  expect(turned.held).toBe(true);
  expect(turned.yaw).toBeGreaterThan(yaw + 0.4);
  expect(errors).toEqual([]);
});
