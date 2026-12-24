import { expect, test } from './play';
import type { Camera, Mesh, Scene } from 'three';
import type { GameServices } from '../../src/contracts';

type Host = Window & {
  __BTK__?: GameServices & { render: { view: { scene: Scene; camera: Camera } } };
};

test('default hands draw, raise each tool and reveal the suit when looking down', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.goto('/?debug');
  await page.waitForFunction(() => !!(window as Host).__BTK__);
  const pose = () =>
    page.evaluate(() => {
      const game = (window as Host).__BTK__;
      const kit = game?.render.view.scene.getObjectByName('first-person-hands');
      // A tool that is put away is not in the hand at all.
      const shown = (name: string) => {
        let one = kit?.getObjectByName(name) ?? null;
        if (!one) return false;
        for (; one; one = one.parent) if (!one.visible) return false;
        return true;
      };
      const hand = kit?.getObjectByName('right-hand');
      const at = game && hand?.getWorldPosition(game.render.camera.position.clone());
      return {
        scanner: shown('held-scanner'),
        receiver: shown('held-receiver'),
        tucked: (at?.z ?? -1) > -0.575,
        raised: (at?.y ?? -1) > -0.25,
        suit: game?.render.scene.getObjectByName('suit')?.parent?.visible,
      };
    });
  await expect
    .poll(pose)
    .toEqual({ scanner: true, receiver: false, raised: false, tucked: false, suit: false });
  // Measure the actual fitted geometry in the camera that draws the tool.
  // Keep its highest point in the bottom 30% of the picture at rest.
  const top = () =>
    page.evaluate(() => {
      const view = (window as Host).__BTK__?.render.view;
      const scanner = view?.scene.getObjectByName('held-scanner') as Mesh | undefined;
      if (!view || !scanner) throw new Error('Missing scanner');
      // The foreground joint exists before its asynchronous mesh lease resolves.
      if (!scanner.geometry.hasAttribute('position')) return 0;
      const positions = scanner.geometry.getAttribute('position');
      if (positions.count === 0) return 0;
      const point = scanner.position.clone();
      let highest = -Infinity;
      for (let i = 0; i < positions.count; i++) {
        point
          .fromBufferAttribute(positions, i)
          .applyMatrix4(scanner.matrixWorld)
          .project(view.camera);
        highest = Math.max(highest, point.y);
      }
      return (1 - highest) / 2;
    });
  await expect.poll(top, { timeout: 60000 }).toBeGreaterThan(0.7);
  // Other tiles can finish loading even while paused. Only count the kit's
  // own draws, including the first frame after the model lease resolves.
  const draws = () =>
    page.evaluate(async () => {
      const game = (window as Host).__BTK__;
      const kit = game?.render.view.scene.getObjectByName('first-person-hands');
      if (!game || !kit) throw new Error('Missing kit');
      const restore: (() => void)[] = [];
      let count = 0;
      kit.traverse((child) => {
        const original = child.onAfterRender.bind(child);
        child.onAfterRender = (...args) => {
          original(...args);
          if (args[3].hasAttribute('position') && args[3].getAttribute('position').count) count++;
        };
        restore.push(() => {
          child.onAfterRender = original;
        });
      });
      const frames = async () => {
        count = 0;
        for (let i = 0; i < 3; i++)
          await new Promise<number>((resolve) => requestAnimationFrame(resolve));
        return count;
      };
      game.clock.setPaused(true);
      try {
        const visible = await frames();
        kit.visible = false;
        return { visible: visible > 0, hidden: await frames() };
      } finally {
        for (const reset of restore) reset();
        kit.visible = true;
        game.clock.setPaused(false);
      }
    });
  await expect.poll(draws, { timeout: 60000 }).toEqual({ visible: true, hidden: 0 });
  // Bring the world camera against a solid face. Only the foreground
  // should still submit the gloves, independent of world zoom or depth.
  await page.evaluate(() => {
    const g = (window as Host).__BTK__;
    if (!g) throw new Error('Missing game');
    g.bus.emit('debug:teleport-requested', { position: [26, 8, 71] });
  });
  await page.waitForFunction(
    () => Math.abs(((window as Host).__BTK__?.render.camera.position.x ?? 0) - 26) < 0.05,
  );
  await page.keyboard.down('w');
  await page.waitForFunction(
    () => ((window as Host).__BTK__?.render.camera.position.z ?? 71) < 70.49,
  );
  await page.keyboard.up('w');
  await expect.poll(draws, { timeout: 60000 }).toEqual({ visible: true, hidden: 0 });
  await page.keyboard.down('c');
  await expect.poll(pose).toMatchObject({ tucked: true, raised: false });
  await page.keyboard.up('c');
  await expect.poll(pose).toMatchObject({ tucked: false, raised: false });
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
