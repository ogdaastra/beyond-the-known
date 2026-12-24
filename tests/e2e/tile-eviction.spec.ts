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
  const cycles = await page.evaluate(async () => {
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
    const seen: Record<'before' | 'empty' | 'after', ReturnType<typeof now>>[] = [];
    const now = () => ({
      squares: loaded.size,
      drawn: drawn(),
      solid: solid(),
      height: world.heightAt(x, z),
    });
    // Not all of the land comes in: what lies deep or underneath stays out until somebody is near.
    const settle = async () => {
      for (let known = -1; known !== loaded.size || !loaded.size;) {
        known = loaded.size;
        await new Promise((resolve) => {
          setTimeout(resolve, 2500);
        });
      }
    };
    world.setFocus([4000, 0, 0]);
    world.setFocus([x, y, z]);
    await settle();
    for (let i = 0; i < 2; i++) {
      const before = now();
      world.setFocus([4000, 0, 0]);
      const empty = now();
      world.setFocus([x, y, z]);
      while (loaded.size < before.squares)
        await new Promise((resolve) => {
          requestAnimationFrame(resolve);
        });
      seen.push({ before, empty, after: now() });
    }
    return seen;
  });
  for (const { before, empty, after } of cycles) {
    expect(before.squares).toBeGreaterThan(60);
    expect(before.drawn).toBeGreaterThan(60);
    expect(empty).toEqual({ squares: 0, drawn: 0, solid: false, height: null });
    expect(after).toEqual(before);
    expect(after.solid).toBe(true);
    expect(after.height).toBeCloseTo(8, 1);
  }
});
