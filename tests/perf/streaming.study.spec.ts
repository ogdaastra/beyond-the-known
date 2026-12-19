import { test, expect } from '@playwright/test';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices };

test('recover the four basin tiles and release their geometry across repeated evictions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 960, height: 540 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  // The orbit has no player controller moving the focus back during the unload.
  await page.goto('/?debug&orbit');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  const result = await page.evaluate(async () => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing debug services');
    const { world, render, bus, physics } = game;
    const spawn = world.spawnPoint();
    const ready = () =>
      [-16, 16].every((x) => [-16, 16].every((z) => world.heightAt(x, z) !== null));
    const frame = () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          resolve();
        });
      });
    const deadline = performance.now() + 30000;
    while (!ready()) {
      if (performance.now() > deadline) throw new Error('Initial terrain unavailable');
      await frame();
    }
    for (let n = 0; n < 30; n++) await frame();
    const initial = render.stats();
    const stalls: number[] = [];
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) stalls.push(entry.duration);
    });
    observer.observe({ type: 'longtask' });
    const cookMs: number[] = [];
    const add = physics.addCollider.bind(physics);
    physics.addCollider = (shape) => {
      const start = performance.now();
      const handle = add(shape);
      if (shape.group === 'terrain') cookMs.push(performance.now() - start);
      return handle;
    };
    let loaded = 0,
      unloaded = 0;
    const offLoad = bus.on('world:chunk-loaded', ({ lod }) => {
      if (lod === 'full') loaded++;
    });
    const offUnload = bus.on('world:chunk-unloaded', () => {
      unloaded++;
    });
    const samples = [];
    try {
      for (let i = 0; i < 10; i++) {
        loaded = unloaded = 0;
        const start = performance.now();
        // Synthetic focus outside the authored envelope. Never move a physical body.
        world.setFocus([2048, 0, 2048]);
        const releaseMs = performance.now() - start;
        if (ready()) throw new Error('Ground remained after eviction');
        await frame();
        const empty = render.stats().geometries;
        const restore = performance.now();
        world.setFocus(spawn);
        while (!ready()) {
          if (performance.now() - restore > 10000) throw new Error('Terrain recovery timed out');
          await frame();
        }
        const recoveryMs = performance.now() - restore;
        await frame();
        samples.push({
          releaseMs,
          recoveryMs,
          empty,
          resident: render.stats().geometries,
          loaded,
          unloaded,
        });
      }
      await frame();
      for (const entry of observer.takeRecords()) stalls.push(entry.duration);
    } finally {
      observer.disconnect();
      offLoad();
      offUnload();
      physics.addCollider = add;
    }
    return { samples, initial, cookMs, stalls };
  });
  expect(errors).toEqual([]);
  expect(result.cookMs).toHaveLength(40);
  for (const sample of result.samples) {
    expect(sample.loaded).toBe(4);
    expect(sample.unloaded).toBe(4);
    expect(sample.resident).toBe(result.initial.geometries);
    expect(sample.empty).toBe(sample.resident - 4);
  }
  console.info(JSON.stringify(result));
});
