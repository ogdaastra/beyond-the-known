import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('default hands draw, raise each tool and reveal the suit when looking down', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await page.waitForFunction(() => !!(window as Host).__BTK__);
  const pose = () =>
    page.evaluate(() => {
      const game = (window as Host).__BTK__;
      const kit = game?.render.scene.getObjectByName('first-person-kit');
      const scanner = kit?.getObjectByName('held-scanner');
      return {
        scanner: scanner?.visible,
        receiver: kit?.getObjectByName('held-receiver')?.visible,
        raised: (scanner?.parent?.position.y ?? -1) > -0.24,
        suit: kit?.getObjectByName('suit')?.parent?.visible,
      };
    });
  await expect.poll(pose).toEqual({ scanner: true, receiver: false, raised: false, suit: false });
  const visible = await page.evaluate(async () => {
    const game = (window as Host).__BTK__;
    const kit = game?.render.scene.getObjectByName('first-person-kit');
    if (!game || !kit) throw new Error('Missing kit');
    game.clock.setPaused(true);
    const frames = async () => {
      for (let i = 0; i < 3; i++)
        await new Promise<number>((resolve) => requestAnimationFrame(resolve));
      return game.render.stats().triangles;
    };
    try {
      const before = await frames();
      kit.visible = false;
      return before - (await frames());
    } finally {
      kit.visible = true;
      game.clock.setPaused(false);
    }
  });
  expect(visible).toBeGreaterThan(0);
  await page.keyboard.down('q');
  await expect.poll(pose).toMatchObject({ raised: true, scanner: true });
  await page.keyboard.up('q');
  await page.keyboard.down('f');
  await expect.poll(pose).toMatchObject({ raised: true, receiver: true, scanner: false });
  await page.keyboard.up('f');
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => document.pointerLockElement !== null);
  await page.evaluate(async () => {
    for (let i = 0; i < 3; i++)
      await new Promise<number>((resolve) => requestAnimationFrame(resolve));
    document.dispatchEvent(new MouseEvent('mousemove', { movementY: 770 }));
  });
  await expect.poll(pose).toMatchObject({ suit: true, receiver: false });
});
