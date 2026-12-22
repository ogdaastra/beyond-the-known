import { expect, test } from '@playwright/test';
import { entityId, type GameServices, type SaveEnvelope } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };
test('use the optional return, arrive on streamed ground and reload at the landing', async ({
  page,
}) => {
  test.setTimeout(360000);
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.locator('#game-canvas').click();
  await page.waitForFunction(() => Boolean(document.pointerLockElement));
  await page.evaluate(() => {
    const g = (window as Host).__BTK__;
    g?.render.setQuality('low');
    g?.bus.emit('debug:teleport-requested', { position: [-20, -25.97, -224] });
  });
  await page.waitForFunction(
    () => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < -220,
  );
  expect(
    await page.evaluate(() =>
      Boolean((window as Host).__BTK__?.render.scene.getObjectByName('homeward')),
    ),
  ).toBe(false);
  await page.evaluate(
    (targets) => {
      const game = (window as Host).__BTK__;
      if (!game) throw new Error('No game');
      for (const target of targets) game.bus.emit('interaction:performed', { target, verb: 'use' });
      game.bus.on('interaction:focus-changed', ({ target }) => {
        document.body.dataset['focus'] = target ?? '';
      });
    },
    ['outer', 'inner'].map((side) => entityId('ruins_sluice_valve_' + side)),
  );
  await page.waitForFunction(() =>
    Boolean((window as Host).__BTK__?.render.scene.getObjectByName('homeward')),
  );
  await page.evaluate(() => {
    const camera = (window as Host).__BTK__?.render.camera;
    if (!camera) throw new Error('No camera');
    const { x, y, z } = camera.position;
    const yaw = Math.atan2(x + 21, z + 225.45);
    const pitch = Math.atan2(-24.45 - y, Math.hypot(x + 21, z + 225.45));
    document.dispatchEvent(
      new MouseEvent('mousemove', {
        movementX: Math.round((camera.rotation.y - yaw) / 0.002),
        movementY: Math.round((camera.rotation.x - pitch) / 0.002),
      }),
    );
  });
  await expect(page.locator('body')).toHaveAttribute('data-focus', 'world_return_cradle', {
    timeout: 45000,
  });
  await page.keyboard.press('e');
  const landed = () =>
    page.waitForFunction(() => {
      const g = (window as Host).__BTK__;
      return (
        g &&
        g.render.camera.position.z > 79 &&
        g.world.heightAt(16, 80) === 8 &&
        g.render.scene.getObjectByName('homeward') !== undefined
      );
    });
  await landed();
  await expect(page.locator('.save-controls')).toContainText('Saved on this device', {
    timeout: 60000,
  });
  // An earlier action can leave the same save message on screen. Wait for
  // the landing checkpoint to reach IndexedDB before tearing down the page.
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const persistence = (window as Host).__BTK__?.persistence;
          const slot = (await persistence?.list())?.[0]?.slot;
          if (!persistence || !slot) return false;
          const save = JSON.parse(await persistence.exportSlot(slot)) as SaveEnvelope;
          const body = save.sections.player?.data as { position?: number[] } | undefined;
          return (body?.position?.[2] ?? 0) > 79;
        }),
      { timeout: 60000 },
    )
    .toBe(true);
  await page.reload();
  await expect(page.locator('.save-controls')).toContainText('Local save restored', {
    timeout: 60000,
  });
  await landed();
});
