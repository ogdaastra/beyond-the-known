import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Scene } from 'three';
import type { GameServices } from '../../src/contracts';

type Host = Window & { __BTK__?: GameServices; __BTK_STATUS__?: { version: string } };

const width = Number(process.env['FOCUS_WIDTH'] ?? 1920);
const height = Number(process.env['FOCUS_HEIGHT'] ?? 1080);
const dpr = Number(process.env['FOCUS_DPR'] ?? 1);
const frames = Number(process.env['FOCUS_FRAMES'] ?? 120);
const requireArt = process.env['FOCUS_ART'] === '1';
const hardware = process.env['FOCUS_HARDWARE'] === '1';

// The shared smoke configuration forces software WebGL even on GPU machines.
if (hardware) test.use({ headless: false, launchOptions: { args: [] } });
test.use({ viewport: { width, height }, deviceScaleFactor: dpr });

test('low preset at the playable spawn with the resident focus area', async ({ page }, info) => {
  test.setTimeout(300_000);
  if (!Number.isInteger(frames) || frames < 20) throw new Error('Use at least 20 frames');
  const errors: string[] = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?debug');
  await page.waitForFunction(() => Boolean((window as Host).__BTK__));
  await page.evaluate(() => {
    (window as Host).__BTK__?.render.setQuality('low');
  });

  // Require full residency before starting the timing window. Keep the actual
  // player camera and equipment pose, even for world-space fallback models.
  await page.waitForFunction(
    (full) => {
      const game = (window as Host).__BTK__;
      if (!game) return false;
      const { render, world } = game;
      if (![-16, 16].every((x) => [-16, 16].every((z) => world.heightAt(x, z) !== null)))
        return false;
      if (!render.scene.getObjectByName('water-surfaces')?.children.length) return false;
      if (!full) return true;
      let sites = 0,
        plants = 0;
      render.scene.traverseVisible(({ name }) => {
        if (name.startsWith('basin_site_')) sites++;
        if (name.startsWith('coastal-')) plants++;
      });
      const uploaded = new Set<string>();
      const view = (render as typeof render & { view?: { scene: Scene } }).view;
      for (const scene of [render.scene, view?.scene]) {
        scene?.traverseVisible((child) => {
          const part: {
            name: string;
            geometry?: { attributes: { position?: { count: number } } };
            material?: { map?: { name: string } | null };
          } = child;
          if (part.geometry?.attributes.position?.count) uploaded.add(part.name);
          const texture = part.material?.map;
          if (texture) uploaded.add(texture.name);
        });
      }
      return (
        [
          'open-glove',
          'grip',
          'held-scanner',
          'coast-grain',
          'coast-rock',
          'coast-vane',
          'coast-cloud',
        ].every((name) => uploaded.has(name)) &&
        sites === 13 &&
        plants === 4 &&
        render.scene.getObjectsByProperty('name', 'basin-outcrops').length === 4 &&
        world.heightAt(-68, -44) === -20
      );
    },
    requireArt,
    { timeout: 45_000 },
  );
  const run = await page.evaluate(async (count) => {
    const host = window as Host;
    const game = host.__BTK__;
    if (!game) throw new Error('Game unavailable');
    const { clock, render } = game;
    const gl = document.querySelector('canvas')?.getContext('webgl2');
    if (!gl) throw new Error('Missing WebGL 2');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    const samples: { frameMs: number; cpuMs: number; draws: number; triangles: number }[] = [];
    const schedule = window.requestAnimationFrame.bind(window);
    let previous = 0,
      index = -20;
    try {
      await new Promise<void>((resolve) => {
        window.requestAnimationFrame = (callback) =>
          schedule((time) => {
            const frame = clock.frame;
            const start = performance.now();
            callback(time);
            const cpuMs = performance.now() - start;
            if (frame === clock.frame || index >= count) return;
            if (index >= 0) {
              const stats = render.stats();
              samples.push({
                frameMs: time - previous,
                cpuMs,
                draws: stats.drawCalls,
                triangles: stats.triangles,
              });
            }
            previous = time;
            if (++index === count) resolve();
          });
      });
    } finally {
      window.requestAnimationFrame = schedule;
    }
    return {
      version: host.__BTK_STATUS__?.version,
      renderer,
      samples,
      stats: render.stats(),
      buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
      preset: render.quality.preset,
    };
  }, frames);
  const mean = (key: keyof (typeof run.samples)[number]) =>
    run.samples.reduce((sum, s) => sum + s[key], 0) / frames;
  const p95 = run.samples.map((s) => s.frameMs).sort((a, b) => a - b)[Math.ceil(frames * 0.95) - 1];
  const summary = {
    fps: 1000 / mean('frameMs'),
    p95,
    cpuMs: mean('cpuMs'),
    stalls: run.samples.filter((s) => s.cpuMs > 50).length,
    draws: mean('draws'),
    triangles: mean('triangles'),
    peakDraws: Math.max(...run.samples.map((s) => s.draws)),
    peakTriangles: Math.max(...run.samples.map((s) => s.triangles)),
  };
  const report = { width, height, dpr, requireArt, hardware, summary, ...run };
  await writeFile(
    process.env['FOCUS_OUT'] ?? info.outputPath('focus.json'),
    JSON.stringify(report, null, 2) + '\n',
  );
  console.info(run.version, run.renderer, run.buffer, summary);
  const image = process.env['FOCUS_IMAGE'];
  if (image) {
    await page.keyboard.press('F3');
    await page.screenshot({ path: image, type: 'jpeg', quality: 85, scale: 'css' });
  }
  expect(errors).toEqual([]);
  expect(run.preset).toBe('low');
  const scale = 0.75 * Math.min(dpr, 2, Math.sqrt((1920 * 1080) / (width * height)));
  expect(run.buffer).toEqual([Math.floor(width * scale), Math.floor(height * scale)]);
  expect(run.samples).toHaveLength(frames);
  expect(summary.peakDraws).toBeLessThan(300);
  expect(summary.peakTriangles).toBeLessThan(750_000);
  if (hardware) {
    expect(requireArt).toBe(true);
    expect([width, height, dpr]).toEqual([1920, 1080, 1]);
    expect(frames).toBeGreaterThanOrEqual(300);
    expect(run.renderer).not.toMatch(
      /swiftshader|llvmpipe|software|microsoft basic render|webkit webgl/i,
    );
    expect(summary.stalls).toBe(0);
    expect(summary.fps).toBeGreaterThanOrEqual(29.95);
    expect(p95).toBeLessThanOrEqual(1000 / 30 + 0.2);
  }
});
