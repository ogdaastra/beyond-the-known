import { expect, test } from '@playwright/test';
import type { Points, BufferGeometry, ShaderMaterial, Vector3 } from 'three';
import type { ThreeRenderService } from '../../src/rendering';

test('default basin draws dusk and drifting particles until motion is reduced', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?debug');
  const read = () =>
    page.evaluate(() => {
      const game = (window as Window & { __BTK__?: { render: ThreeRenderService } }).__BTK__;
      if (!game) return null;
      const { scene } = game.render;
      const motes = scene.getObjectByName('air-motes') as
        Points<BufferGeometry, ShaderMaterial> | undefined;
      const drift = motes?.material.uniforms['drift']?.value as Vector3 | undefined;
      return {
        color: scene.fog?.color.getHex(),
        visible: motes?.visible,
        points: game.render.renderer.info.render.points,
        x: drift?.x,
      };
    });
  await expect.poll(read).toMatchObject({ visible: true, points: 48 });
  const before = await read();
  await expect.poll(async () => (await read())?.x).not.toBe(before?.x);
  expect(before?.color).not.toBe(0xdfe8dd);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const reduce = page.getByLabel('Reduce motion');
  await reduce.check();
  await expect.poll(read).toMatchObject({ visible: false, points: 0, color: before?.color });
  await reduce.uncheck();
  await expect.poll(read).toMatchObject({ visible: true, points: 48, color: before?.color });
});
