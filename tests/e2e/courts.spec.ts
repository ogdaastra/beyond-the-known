import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
type Host = Window & { __BTK__?: GameServices };

test('broken stone arcs frame at least eighteen reachable stops', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 320, height: 180 });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    game?.render.setQuality('low');
    game?.bus.emit('debug:teleport-requested', { position: [-12, 2, -40] });
  });
  await page.waitForFunction(() => {
    const g = (window as Host).__BTK__;
    return (
      g &&
      g.render.camera.position.z < -39 &&
      g.world.heightAt(8, 48) !== null &&
      g.world.heightAt(-18, -224) !== null &&
      g.world.heightAt(18, -184) !== null
    );
  });
  const sites = await page.evaluate(() => {
    const g = (window as Host).__BTK__;
    if (!g) throw new Error('Missing game');
    const centres = g.content.bundle.discoveries.flatMap((d) =>
      d.location && !d.deprecated ? [d.location.position] : [],
    );
    return centres.filter(([x, , z]) => {
      let points = 0;
      for (let i = 0; i < 32; i++) {
        const a = (i * Math.PI) / 16;
        for (const r of [2.8, 3.3, 3.78]) {
          const u = x + Math.cos(a) * r,
            v = z + Math.sin(a) * r;
          const y = g.world.heightAt(u, v);
          if (y === null) continue;
          const hit = g.physics.raycast([u, y + 3, v], [0, -1, 0], 3, ['static']);
          if (hit?.userData === 'route-stone') {
            points++;
            break;
          }
        }
      }
      return points >= 6;
    }).length;
  });
  expect(sites).toBeGreaterThanOrEqual(18);
});
