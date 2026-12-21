import { expect, test } from '@playwright/test';
import type { Mesh, MeshBasicMaterial } from 'three';
import type { GameServices, SaveSlotId } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('story carvings draw on the walk and their inlay remembers a visit', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(
    () => typeof (window as Host).__BTK__?.world.heightAt(0, 15) === 'number',
  );
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    const floor = game?.world.heightAt(0, 15);
    if (!game || typeof floor !== 'number') throw new Error('No ground');
    game.bus.emit('debug:teleport-requested', { position: [0, floor, 15] });
  });
  await expect(page.locator('.interaction-prompt')).toHaveText('E · listen', { timeout: 15000 });
  const result = await page.evaluate(async () => {
    const g = (window as Host).__BTK__;
    const root = g?.render.scene.getObjectByName('story-kit');
    const site = root?.children.find((s) => s.position.x === 0 && s.position.z === 12);
    const inset = site?.getObjectByName('story-inlay') as Mesh | undefined;
    if (!g || !root || !inset) throw new Error('Missing carving');
    const lamp = inset.material as MeshBasicMaterial;
    const slot = 'main_slot_2' as SaveSlotId;
    await g.persistence.save(slot, 'manual');
    const original = inset.onAfterRender.bind(inset);
    let drew = false;
    inset.onAfterRender = (...args) => {
      original(...args);
      drew = true;
    };
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    inset.onAfterRender = original;
    return {
      drew,
      red: lamp.color.r,
      forms: new Set(root.children.map((s) => s.name)).size,
      sites: root.children.length,
    };
  });
  expect(result.drew).toBe(true);
  expect(result.forms).toBe(3);
  expect(result.sites).toBeGreaterThanOrEqual(15);
  await page.keyboard.press('e');
  const red = () =>
    page.evaluate(() => {
      const group = (window as Host).__BTK__?.render.scene.getObjectByName('story-kit');
      const inset = group?.children
        .find((s) => s.position.x === 0 && s.position.z === 12)
        ?.getObjectByName('story-inlay') as Mesh | undefined;
      return (inset?.material as MeshBasicMaterial).color.r;
    });
  await expect.poll(red).toBeLessThan(result.red / 2);
  await page.evaluate(() =>
    (window as Host).__BTK__?.persistence.load('main_slot_2' as SaveSlotId),
  );
  await expect.poll(red).toBe(result.red);
});
