import layout from '../../public/streamed/world.json' with { type: 'json' };
import { expect, test } from './play';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('land that is left behind is let go of, and comes back whole', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() => (window as Host).__BTK__?.world.heightAt(16, 80));
  // Freeze player-driven focus while exercising the production stream.
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => (window as Host).__BTK__?.clock.paused);
  const cycles = await page.evaluate(async (tiles) => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('No game');
    const { world, bus, render, physics } = game;
    const loaded = new Set<string>();
    bus.on('world:chunk-loaded', ({ chunk }) => {
      loaded.add(chunk);
    });
    bus.on('world:chunk-unloaded', ({ chunk }) => {
      loaded.delete(chunk);
    });
    const [x, y, z] = world.spawnPoint();
    const solid = () => physics.raycast([x, y + 3, z], [0, -1, 0], 6, ['terrain']) !== null;
    const drawn = () => render.scene.children.filter(({ name }) => name === 'land').length;
    const seen = [];
    for (let i = 0; i < 2; i++) {
      world.setFocus([800, 0, 0]);
      const empty = { drawn: drawn(), solid: solid(), height: world.heightAt(x, z) };
      world.setFocus([x, y, z]);
      while (loaded.size < tiles)
        await new Promise((resolve) => {
          requestAnimationFrame(resolve);
        });
      await new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
      seen.push({ empty, back: drawn(), solid: solid(), height: world.heightAt(x, z) });
    }
    return seen;
  }, layout.tiles.length);
  for (const { empty, back, solid, height } of cycles) {
    expect(empty).toEqual({ drawn: 0, solid: false, height: null });
    expect(back).toBe(layout.tiles.length);
    expect(solid).toBe(true);
    expect(height).toBeCloseTo(8, 1);
  }
});
