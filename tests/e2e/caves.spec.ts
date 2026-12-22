import { expect, test } from '@playwright/test';
import type { Mesh, MeshLambertMaterial, BufferGeometry } from 'three';
import type { GameServices } from '../../src/contracts';
type Host = Window & {
  echoes?: number;
  __BTK__?: GameServices & { render: { view: { scene: GameServices['render']['scene'] } } };
};

test('both submerged passages carry the player under a solid ceiling to open water', async ({
  page,
}) => {
  test.setTimeout(360000);
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.keyboard.press('z');
  await page.evaluate(() => {
    const host = window as Host;
    host.echoes = 0;
    host.__BTK__?.bus.on('ui:notification', ({ text }) => {
      if (text === 'Bubbles echo overhead.') host.echoes = (host.echoes ?? 0) + 1;
    });
  });
  for (const [name, x, y, z] of [
    ['shelf-west', -32, -12, -178],
    ['shelf-east', 24, -19, -198],
  ] as const) {
    await page.evaluate(
      ({ x, y, z }) => {
        const game = (window as Host).__BTK__;
        game?.render.setQuality('low');
        game?.bus.emit('debug:teleport-requested', { position: [x, y + 0.5, z + 1.5] });
      },
      { x, y, z },
    );
    await page.waitForFunction(
      ({ name, x }) => {
        const game = (window as Host).__BTK__;
        return (
          game?.render.camera.position.x === x && game.render.scene.getObjectByName(name)?.visible
        );
      },
      { name, x },
    );
    await page.waitForFunction((name) => {
      const game = (window as Host).__BTK__;
      const wall = game?.render.scene.getObjectByName(name) as
        Mesh<BufferGeometry, MeshLambertMaterial> | undefined;
      const blades = wall?.getObjectByName('passage-reeds') as
        Mesh<BufferGeometry, MeshLambertMaterial> | undefined;
      return (
        wall?.material.map?.name === 'coast-cliff' &&
        blades?.visible &&
        blades.material.map?.name === 'coast-vane' &&
        game?.render.scene.getObjectByName('shelf-drift')?.visible
      );
    }, name);
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(
        (z) => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < z - 4,
        z,
      );
      const under = await page.evaluate(() => {
        const game = (window as Host).__BTK__;
        if (!game) throw new Error('No player');
        const { x, y, z } = game.render.camera.position;
        return {
          roof: game.physics.raycast([x, y, z], [0, 1, 0], 10, ['static'])?.distance,
          wet: game.world.sampleWater([x, y, z]).submerged,
        };
      });
      expect(under.wet).toBe(true);
      expect(under.roof).toBeGreaterThan(1);
      await page.waitForFunction(
        (z) => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < z - 11,
        z,
      );
    } finally {
      await page.keyboard.up('w');
    }
    const exit = await page.evaluate(() => {
      const game = (window as Host).__BTK__;
      if (!game) throw new Error('No player');
      const { x, y, z } = game.render.camera.position;
      return { open: !game.physics.raycast([x, y, z], [0, 1, 0], 30, ['static']), y };
    });
    expect(await page.evaluate(() => (window as Host).echoes)).toBe(name === 'shelf-west' ? 1 : 2);
    expect(exit.open).toBe(true);
    expect(exit.y).toBeCloseTo(y + 0.5 + 1.62, 1);
  }
});

test('swimming straight up below the west roof leads back to air', async ({ page }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    game?.render.setQuality('low');
    game?.bus.emit('debug:teleport-requested', { position: [-32, -11.5, -182] });
  });
  await page.waitForFunction(() => {
    const game = (window as Host).__BTK__;
    return (
      game?.render.camera.position.x === -32 &&
      game.render.camera.position.y < -9 &&
      game.render.scene.getObjectByName('shelf-west')?.visible
    );
  });
  await page.keyboard.down('Space');
  try {
    await page.waitForFunction(
      () =>
        ((window as Host).__BTK__?.render.view.scene.getObjectByName('open-glove')?.rotation.x ??
          0) > 0.92,
    );
    await page.waitForFunction(
      () => ((window as Host).__BTK__?.render.camera.position.y ?? -1) > 0,
    );
  } finally {
    await page.keyboard.up('Space');
  }
  const z = await page.evaluate(() => (window as Host).__BTK__?.render.camera.position.z);
  expect(z).toBeLessThan(-188);
});
