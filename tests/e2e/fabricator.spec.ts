import type { GameServices } from '../../src/contracts';
import { expect, test, type Page } from './play';
import { enter, face, make, menu, outfit, pass, prompt, thing } from './field';

type Host = Window & { __BTK__?: GameServices };

/** Where they stand, which way they look, and whether the mouse turns the view. */
const self = (page: Page) =>
  page.evaluate(() => {
    const { position, rotation } = (window as Host).__BTK__?.render.camera ?? {};
    return {
      x: position?.x ?? 0,
      yaw: rotation?.y ?? 0,
      held: !!document.pointerLockElement,
    };
  });
/**
 * How far the corners of the hologram are from the light in the frame of the machine, in pixels at
 * most. That light is a part of the scene, so it says where the wall is that all of this is on.
 */
const loose = (page: Page) =>
  page.evaluate(() => {
    const { camera, scene } = (window as Host).__BTK__?.render ?? {};
    const light = scene?.getObjectByName('fabricator-light');
    const sheet = document.querySelector<HTMLElement>('.fabricator-menu[open]');
    if (!camera || !light || !sheet) return NaN;
    const { width, height, transform } = getComputedStyle(sheet);
    const lies = new DOMMatrix(transform);
    const [wide, high] = [parseFloat(width), parseFloat(height)];
    return Math.max(
      ...[0, 1].flatMap((right) =>
        [0, 1].map((down) => {
          const there = light.position.clone().set(0, 1 - down, right ? -1 : 1);
          light.localToWorld(there).project(camera);
          const here = lies.transformPoint({ x: right * wide, y: down * high });
          return Math.hypot(
            here.x / here.w - ((there.x + 1) / 2) * innerWidth,
            here.y / here.w - ((1 - there.y) / 2) * innerHeight,
          );
        }),
      ),
    );
  });
/**
 * Hold a key until it has taken them this far. The page itself lets go of it, in that very frame: by
 * the time a test has looked, they are a metre further, and that is out of reach of the machine.
 */
const step = (page: Page, code: 'KeyS' | 'KeyD', metres: number) =>
  page.evaluate(
    async ([code, metres]) => {
      const { position } = (window as Host).__BTK__?.render.camera ?? {};
      if (!position) throw new Error('No camera');
      const from = position.clone();
      document.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      while (Math.hypot(position.x - from.x, position.z - from.z) < metres)
        await new Promise(requestAnimationFrame);
      document.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
    },
    [code, metres] as const,
  );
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
    pack: [
      { item: 'itm_horn_fibre', count: 12 },
      { item: 'itm_iron_slate', count: 12 },
    ],
    handled: ['itm_horn_fibre', 'itm_iron_slate'],
  });
  await page.mouse.move(640, 360);
  await face(page, [25.4, 8.3, 85.2], [...machine]);
  await pass(page, 0.5);
  await expect(menu(page)).toHaveCount(0);

  // It comes out by itself, and the mouse is a pointer. The game goes on, with the keys.
  await page.keyboard.down('w');
  const sheet = page.getByRole('dialog', { name: 'Bodger' });
  await expect(sheet).toHaveAttribute('data-stood', '');
  // Close enough that a step back in a slow frame, which is a long one, is not one out of reach.
  await expect.poll(async () => (await self(page)).x).toBeGreaterThan(28);
  await page.keyboard.up('w');
  const near = await self(page);
  expect(near.held).toBe(false);
  await expect(sheet.locator(':focus')).toHaveCount(0);
  expect(await page.evaluate(() => (window as Host).__BTK__?.clock.paused)).toBe(false);
  await step(page, 'KeyS', 0.15);
  await pass(page, 0.5);
  await expect(sheet).toBeVisible();

  // It hangs in the machine like a picture on a wall, from wherever they look at it.
  await expect.poll(() => loose(page)).toBeLessThan(12);
  // To the right, because the charger hangs on the left and can be used as well.
  await step(page, 'KeyD', 0.25);
  await pass(page, 0.5);
  await expect.poll(() => loose(page)).toBeLessThan(12);
  await expect(prompt(page)).toBeHidden();
  // Behind their back it is out of sight, whatever it is still doing to come up.
  expect(
    await sheet.evaluate((node) => {
      node.toggleAttribute('data-astray', true);
      const { opacity } = getComputedStyle(node);
      node.toggleAttribute('data-astray', false);
      return opacity;
    }),
  ).toBe('0');

  // A group opens sideways, and shuts when it is pressed once more.
  const parts = sheet.getByRole('button', { name: /^Components/ });
  const cord = sheet.getByRole('button', { name: /^Horn cord/ });
  if ((await parts.getAttribute('aria-expanded')) === 'false') await parts.click();
  await expect(cord).toBeInViewport({ ratio: 1 });
  await parts.click();
  await expect(parts).toHaveAttribute('aria-expanded', 'false');
  await expect(cord).toHaveCount(0);

  // Whatever the pointer rests on says what it takes. One click makes it.
  await (await thing(page, /^Horn cord/)).hover();
  await expect(sheet).toContainText('Hornhair');
  await expect(sheet).toContainText('Click · Make');
  // That very thing is built behind it, so it gets out of the way, and comes back by itself.
  await Promise.all([
    page.waitForFunction(
      () =>
        !!document.querySelector('.fabricator-menu[data-away]') &&
        (window as Host).__BTK__?.render.scene.getObjectByName('printed-itm_horn_cord')?.visible,
    ),
    make(page, 'Horn cord'),
  ]);
  await expect(sheet).not.toHaveAttribute('data-away');

  // Whoever does not want to watch presses again, wherever they are on it. It is done at once, and
  // the next one is made without a show.
  await cord.click();
  await expect(sheet).toHaveAttribute('data-away', '');
  await pass(page, 0.5);
  const stage = (await sheet.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  await page.mouse.click(stage.x + stage.width / 2, stage.y + stage.height / 2);
  await expect(sheet).not.toHaveAttribute('data-away');
  await expect(sheet.getByRole('status')).toContainText('made');

  // That goes for more of the same. Something else has not been seen yet, so it gets its show.
  await sheet.getByRole('button', { name: /^Flakeiron plate/ }).click();
  await expect(sheet).toHaveAttribute('data-away', '');
  await expect(sheet).not.toHaveAttribute('data-away');

  // Without a mouse, Enter goes onto it. No key uses the machine itself.
  await page.keyboard.press('e');
  await expect(sheet.locator(':focus')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(sheet.locator('.fab-group:focus')).toHaveCount(1);

  // Put away by hand, it stays away until they have been somewhere else.
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  await expect.poll(async () => (await self(page)).held).toBe(true);
  await pass(page, 1);
  await page.keyboard.press('e');
  await pass(page, 0.5);
  await expect(menu(page)).toHaveCount(0);
  await expect(prompt(page)).toBeHidden();
  await face(page, [25.4, 8.3, 85.2], [...machine]);
  await pass(page, 0.3);
  await face(page, [...front], [...machine]);
  await expect(sheet).toHaveAttribute('data-stood', '');

  // A look at something else for a moment does as well, where there is no room to step away.
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  await face(page, [...front], [20, 9.4, 85.2]);
  await pass(page, 1.5);
  await expect(menu(page)).toHaveCount(0);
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
