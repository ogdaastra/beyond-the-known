import { test, expect } from '@playwright/test';
import type { DirectionalLight } from 'three';
import type { GameServices } from '../../src/contracts';
import type { ThreeRenderService } from '../../src/rendering';

type Host = Window & { __BTK__?: GameServices };

test('compare static shadow reuse with a full redraw on the range', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.goto('/?debug&range');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  const runs = await page.evaluate(async () => {
    const game = (window as Host).__BTK__;
    if (!game) throw new Error('Missing debug services');
    const render = game.render as ThreeRenderService;
    const root = render.scene.getObjectByName('test-environment');
    const sun = root?.getObjectByProperty('isDirectionalLight', true) as
      DirectionalLight | undefined;
    const blocks = root?.getObjectByName('range-blocks');
    if (!sun || !blocks) throw new Error('Missing range light or batch');
    render.setQuality('medium');
    const radius = render.quality.shadowDistance;
    const shadow = sun.shadow;
    shadow.mapSize.set(1024, 1024);
    Object.assign(shadow.camera, {
      left: -radius,
      right: radius,
      bottom: -radius,
      top: radius,
      near: 0.5,
      far: 250,
    });
    shadow.camera.updateProjectionMatrix();
    shadow.normalBias = 0.016;
    const draw = render.render.bind(render);
    // Measure render submission only. Leave player, physics and the loop untouched.
    async function sample() {
      const cpu: number[] = [],
        intervals: number[] = [];
      let previous = 0;
      let n = -30;
      await new Promise<void>((resolve) => {
        render.render = () => {
          const start = performance.now();
          draw();
          const end = performance.now();
          if (n >= 0) {
            cpu.push(end - start);
            intervals.push(start - previous);
          }
          previous = start;
          if (++n === 120) resolve();
        };
      });
      render.render = draw;
      const mean = (a: number[]) => a.reduce((sum, v) => sum + v, 0) / a.length;
      return {
        ...render.stats(),
        fps: 1000 / mean(intervals),
        p95: intervals.sort((a, b) => a - b)[113],
        cpu: mean(cpu),
        stalls: cpu.filter((v) => v > 50).length,
      };
    }
    const before = await sample();
    sun.castShadow = true;
    blocks.castShadow = blocks.receiveShadow = true;
    const redraw = await sample();
    shadow.autoUpdate = false;
    const requestRefresh = () => {
      shadow.needsUpdate = true;
    };
    requestRefresh();
    const cached = await sample();
    if (!shadow.map || shadow.needsUpdate) throw new Error('Expected completed shadow refresh');
    const texture = shadow.map;
    requestRefresh();
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => {
        resolve();
      }),
    );
    const refreshed = render.stats().drawCalls;
    const reused = shadow.map === texture;
    render.setQuality('low');
    const disabled = !render.renderer.shadowMap.enabled;
    return { before, redraw, cached, refreshed, reused, disabled };
  });
  console.info(runs);
  expect(errors).toEqual([]);
  expect(runs.redraw.drawCalls).toBeGreaterThan(runs.before.drawCalls);
  expect(runs.cached.drawCalls).toBe(runs.before.drawCalls);
  expect(runs.cached.triangles).toBe(runs.before.triangles);
  expect(runs.refreshed).toBe(runs.redraw.drawCalls);
  expect(runs.reused).toBe(true);
  expect(runs.disabled).toBe(true);
});
