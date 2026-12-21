import layout from '../../public/streamed/world.json' with { type: 'json' };
import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('tile eviction releases resident and late model leases exactly once', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 480, height: 270 });
  await page.goto('/?debug');
  await page.waitForFunction(() => {
    const game = (window as Host).__BTK__;
    return (
      game &&
      game.render.scene.children.filter((o) => o.name.startsWith('basin-art-')).length === 6 &&
      [-1, 1].every((x) => [-1, 1].every((z) => game.world.heightAt(x, z) !== null))
    );
  });
  // Freeze player-driven focus while exercising the production stream.
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => (window as Host).__BTK__?.clock.paused);
  const result = await page.evaluate(async (tileCount) => {
    const game = (window as Host).__BTK__;
    if (!game?.render.assets) throw new Error('No model service');
    const { world, bus, render } = game;
    const assets = game.render.assets;
    const load = assets.loadModel.bind(assets);
    const departures: string[] = [];
    const loaded = new Set<string>();
    const off = bus.on('world:chunk-unloaded', ({ chunk }) => {
      departures.push(chunk);
    });
    const on = bus.on('world:chunk-loaded', ({ chunk }) => {
      loaded.add(chunk);
    });
    const roots = () => render.scene.children.filter((o) => o.name.startsWith('basin-art-')).length;
    const expected = roots();
    const leases = 4;
    const evict = () => {
      world.setFocus([800, 0, 0]);
    };
    const until = async (ready: () => boolean) => {
      while (!ready())
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => {
            resolve();
          }),
        );
    };
    evict();
    departures.length = 0;
    const cycles = [];
    try {
      for (const delayed of [false, true]) {
        loaded.clear();
        const releases: number[] = [];
        let resume: (() => void) | undefined;
        const gate = new Promise<void>((resolve) => {
          resume = resolve;
        });
        assets.loadModel = async (url) => {
          const lease = await load(url);
          const i = releases.push(0) - 1;
          if (delayed) await gate;
          return {
            asset: lease.asset,
            release() {
              releases[i] = (releases[i] ?? 0) + 1;
              lease.release();
            },
          };
        };
        world.setFocus(world.spawnPoint());
        await until(() => loaded.size === tileCount && releases.length >= leases);
        const mounted = roots();
        evict();
        resume?.();
        await until(() => releases.every((count) => count > 0));
        cycles.push({
          mounted,
          releases,
          remaining: roots(),
          stale: !!render.scene.getObjectByName('basin_site_03'),
        });
      }
      return { expected, leases, cycles, departures };
    } finally {
      assets.loadModel = load;
      off();
      on();
    }
  }, layout.tiles.length);
  // Terrain-only builds have no model leases. Only the four basin tiles own one each.
  expect(result.expected).toBe(6);
  expect(result.departures.sort()).toEqual(
    layout.tiles
      .map(({ x, z }) => [x, z].join(','))
      .sort()
      .flatMap((key) => [key, key]),
  );
  for (const cycle of result.cycles) {
    expect(cycle.mounted).toBe(result.expected);
    expect(cycle.releases).toEqual(Array.from({ length: result.leases }, () => 1));
    expect(cycle.remaining).toBe(0);
    expect(cycle.stale).toBe(false);
  }
});
