import { test, expect } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
import type { Mesh } from 'three';
type Host = Window & { __BTK__?: GameServices };
test('the floor keeps its pale shell bands under the northern water', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() =>
    Boolean((window as Host).__BTK__?.render.scene.getObjectByName('shelf-ribs')),
  );
  await page.evaluate(() => {
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position: [0, -12, -184] });
  });
  await page.waitForFunction(
    () => ((window as Host).__BTK__?.render.camera.position.z ?? 0) < -183,
  );
  const samples = await page.evaluate(() => {
    const scene = (window as Host).__BTK__?.render.scene;
    let bright = 0,
      steep = 0;
    for (const entry of scene?.children ?? []) {
      const m: {
        isMesh?: boolean;
        geometry?: Mesh['geometry'];
        position: Mesh['position'];
        visible: boolean;
      } = entry;
      if (!m.isMesh || !m.geometry || m.position.z !== -256 || !m.visible) continue;
      const g = m.geometry,
        pos = g.getAttribute('position'),
        tint = g.getAttribute('color'),
        normal = g.getAttribute('normal');
      if (!g.hasAttribute('color') || !g.hasAttribute('normal')) continue;
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) > -8 || pos.getZ(i) > 90) continue;
        if (normal.getY(i) > 0.9 && tint.getY(i) > 1.25) bright++;
        if (normal.getY(i) < 0.39 && tint.getZ(i) > tint.getX(i)) steep++;
      }
    }
    return [bright, steep];
  });
  expect(samples[0]).toBeGreaterThan(20);
  expect(samples[1]).toBeGreaterThan(5);
});
