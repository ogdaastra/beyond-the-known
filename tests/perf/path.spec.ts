import { writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import type { ThreeRenderService } from '../../src/rendering';
import type { GameServices } from '../../src/contracts';

type DebugWindow = Window & { __BTK__?: GameServices; __BTK_STATUS__?: { version: string } };

// A slow renderer may let the HUD remove one caption before the next pulse.
// Track DOM identities only during setup, outside the measured callbacks.
async function pulseCounter(page: Page) {
  const pulses = page.locator('.hud-notification').filter({ hasText: 'A pulse sounds.' });
  const arrivals = await page.evaluateHandle(() => new Set<Element>());
  return {
    count: () =>
      pulses.evaluateAll((items, seen) => {
        for (const item of items) if (item.checkVisibility()) seen.add(item);
        return seen.size;
      }, arrivals),
    dispose: () => arrivals.dispose(),
  };
}

test('the orbit counts separate visible pulses even after the first expires', async ({ page }) => {
  const caption = '<div class="hud-notification">A pulse sounds.</div>';
  await page.setContent(caption + '<div hidden>' + caption + '</div>');
  const pulses = await pulseCounter(page);
  try {
    expect(await pulses.count()).toBe(1);
    expect(await pulses.count()).toBe(1);
    await page
      .locator('.hud-notification')
      .first()
      .evaluate((node) => {
        node.remove();
      });
    expect(await pulses.count()).toBe(1);
    await page.evaluate((html) => {
      document.body.insertAdjacentHTML('beforeend', html);
    }, caption);
    expect(await pulses.count()).toBe(2);
  } finally {
    await pulses.dispose();
  }
});

test('measure a fixed orbit in the production build', async ({ page }, info) => {
  const width = Number(process.env['PERF_WIDTH'] ?? 960);
  const frames = Number(process.env['PERF_FRAMES'] ?? 120);
  const variant = process.env['PERF_SCENE'] ?? 'full';
  if (!Number.isInteger(width) || width < 320 || !Number.isInteger(frames) || frames < 20)
    throw new Error('Invalid width or frame count');
  if (!['full', 'no-sky', 'sky-only', 'empty', 'surface', 'underwater'].includes(variant))
    throw new Error('Unknown scene');
  const preset = process.env['PERF_PRESET'] ?? 'medium';
  if (preset !== 'low' && preset !== 'medium' && preset !== 'high')
    throw new Error('Unknown quality preset');
  const location = process.env['PERF_MAP'] ?? (variant === 'full' ? 'basin' : 'range');
  if (location !== 'range' && location !== 'basin') throw new Error('Unknown map');
  if (location === 'basin' && variant !== 'full') throw new Error('Isolation uses the range');
  const populated = process.env['PERF_POPULATED'] === '1';
  if (populated && location !== 'basin') throw new Error('Population checks require the basin');
  const viewport = { width, height: Math.round((width * 9) / 16) };
  await page.setViewportSize(viewport);
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('THREE.WebGLProgram'))
      errors.push(message.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(location === 'basin' ? '/?debug' : '/?debug&range');
  await page.waitForFunction(() => Boolean((window as DebugWindow).__BTK__));
  if (location === 'basin') {
    // Check all four quadrants before warm-up, independently of mesh names.
    await page.waitForFunction(() => {
      const game = (window as DebugWindow).__BTK__;
      return (
        game && [-16, 16].every((x) => [-16, 16].every((z) => game.world.heightAt(x, z) !== null))
      );
    });
  }
  if (populated) {
    // Terrain can be ready before asynchronous model leases. Never benchmark
    // placeholders or a partially loaded basin as the populated scene.
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const scene = (window as DebugWindow).__BTK__?.render.scene;
            let sites = 0,
              patches = 0,
              models = 0;
            scene?.traverseVisible(({ name }) => {
              if (name.startsWith('basin_site_')) sites++;
              if (name.startsWith('coastal-')) patches++;
              if (name === 'wildlife-model') models++;
            });
            const levels = scene?.getObjectsByProperty('name', 'wildlife-model').length;
            return { sites, patches, models, levels };
          }),
        { timeout: 30_000 },
      )
      .toEqual({ sites: 13, patches: 4, models: 3, levels: 6 });
    const pulses = await pulseCounter(page);
    try {
      expect(await pulses.count()).toBe(0);
      await page.keyboard.down('f');
      await expect.poll(pulses.count, { timeout: 20_000 }).toBeGreaterThanOrEqual(2);
    } finally {
      await pulses.dispose();
    }
  }
  const run = await page.evaluate(
    async ({ frames, variant, preset }) => {
      const host = window as DebugWindow;
      const services = host.__BTK__;
      if (!services) throw new Error('Debug services missing');
      const { clock, render } = services;
      render.setQuality(preset);
      const sky = render.scene.getObjectByName('day-sky');
      const range = render.scene.getObjectByName('test-environment');
      const service = render as ThreeRenderService;
      if (variant === 'surface' || variant === 'underwater') {
        // Reuse the reference orbit. Only the water level and camera medium change.
        const submerged = variant === 'underwater';
        service.setWaterSurfaces([
          { min: [-48, -48], max: [48, 48], surfaceY: submerged ? 11 : 1 },
        ]);
        services.bus.emit('player:medium-changed', {
          medium: submerged ? 'water' : 'air',
          depth: submerged ? 2 : 0,
        });
      } else if (variant !== 'full') {
        if (!sky || !range) throw new Error('Isolation requires the M1 scene');
        sky.visible = variant === 'sky-only';
        range.visible = variant === 'no-sky';
      }
      const gl = document.querySelector('canvas')?.getContext('webgl2');
      if (!gl) throw new Error('Missing WebGL 2');
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      const samples: { cpuMs: number; frameMs: number; drawCalls: number; triangles: number }[] =
        [];
      const draw = service.render.bind(service);
      // Override camera pose immediately before submission, after normal player/orbit updates.
      const warmup = 30;
      let index = -warmup;
      service.render = () => {
        const angle = (2 * Math.PI * index) / frames;
        render.camera.position.set(34 * Math.sin(angle), 9, 34 * Math.cos(angle));
        render.camera.lookAt(0, 4, -8);
        draw();
      };
      const schedule = window.requestAnimationFrame.bind(window);
      let previous = 0;
      await new Promise<void>((resolve) => {
        // Only count callbacks which actually advance the game. The first callback
        // was scheduled before instrumentation and is left out of the warmup.
        window.requestAnimationFrame = (callback) =>
          schedule((time) => {
            const before = clock.frame;
            const start = performance.now();
            callback(time);
            const cpuMs = performance.now() - start;
            if (clock.frame === before || index >= frames) return;
            if (index >= 0) {
              const { drawCalls, triangles } = render.stats();
              samples.push({ cpuMs, frameMs: time - previous, drawCalls, triangles });
            }
            previous = time;
            if (++index === frames) resolve();
          });
      });
      window.requestAnimationFrame = schedule;
      service.render = draw;
      return {
        surfaces: render.scene.getObjectByName('water-surfaces')?.children.length ?? 0,
        version: host.__BTK_STATUS__?.version,
        renderer,
        preset: render.quality.preset,
        buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        warmup,
        samples,
      };
    },
    { frames, variant, preset } as const,
  );
  if (populated) await page.keyboard.up('f');
  // The HUD reports the six most expensive rolling system averages. Read once,
  // outside the measured callback. Preserve missing rows as missing.
  const readout = await page.locator('.hud-debug > div').first().innerText();
  const systemsMs: Record<string, number> = {};
  for (const [, id, ms] of readout.matchAll(/^\s*([\w-]+)\s+([\d.]+) ms$/gm)) {
    if (id && ms) systemsMs[id] = Number(ms);
  }
  expect(Object.keys(systemsMs).length).toBeGreaterThan(0);
  expect(run.preset).toBe(preset);
  expect(errors).toEqual([]);
  expect(run.samples).toHaveLength(frames);
  expect(
    run.samples.every(
      (s) =>
        s.cpuMs >= 0 &&
        s.frameMs > 0 &&
        Number.isFinite(s.triangles) &&
        Number.isFinite(s.drawCalls),
    ),
  ).toBe(true);
  if (variant !== 'empty')
    expect(run.samples.some((s) => s.drawCalls > 0 && s.triangles > 0)).toBe(true);
  const mean = (key: keyof (typeof run.samples)[number]) =>
    run.samples.reduce((total, s) => total + s[key], 0) / frames;
  const summary = {
    fps: 1000 / mean('frameMs'),
    frameMsP95: run.samples.map((s) => s.frameMs).sort((a, b) => a - b)[
      Math.ceil(0.95 * frames) - 1
    ],
    cpuMs: mean('cpuMs'),
    cpuStalls: run.samples.filter((s) => s.cpuMs > 50).length,
    drawCalls: mean('drawCalls'),
    triangles: mean('triangles'),
  };
  const peaks = {
    draws: Math.max(...run.samples.map((s) => s.drawCalls)),
    triangles: Math.max(...run.samples.map((s) => s.triangles)),
  };
  const path = process.env['PERF_OUT'] ?? info.outputPath('perf.json');
  await writeFile(
    path,
    JSON.stringify(
      { location, populated, systemsMs, variant, viewport, frames, summary, peaks, ...run },
      null,
      2,
    ) + '\n',
  );
  console.info(path, location, preset, run.renderer, summary, peaks, systemsMs);
  if (populated) {
    expect(peaks.draws).toBeLessThan(300);
    expect(peaks.triangles).toBeLessThan(preset === 'low' ? 750_000 : 2_000_000);
  }
});
