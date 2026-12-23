import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { GameServices } from '../../src/contracts';
import type { ThreeRenderService } from '../../src/rendering';

type Host = Window & { __BTK__?: GameServices };
const hardware = process.env['SHADER_HARDWARE'] === '1';
const viewport = hardware ? { width: 1920, height: 1080 } : { width: 640, height: 360 };
test.use({ viewport, deviceScaleFactor: 1 });
if (hardware) test.use({ headless: false, launchOptions: { args: [] } });

// Opt in with playwright test -c tests/perf/studies.config.ts shader.study.
// Use the complete render path even on SwiftShader. Only compare like devices and buffer sizes.
test('time the full render at spawn at fixed medium resolution', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?debug&passes');
  await page.waitForFunction(
    () => {
      const game = (window as Host).__BTK__;
      return (
        game &&
        game.clock.frame > 0 &&
        game.render.scene.getObjectByName('scenery-mane-far')?.visible
      );
    },
    undefined,
    { timeout: 90000 },
  );

  const report = await page.evaluate(
    async (frames) => {
      const service = (window as Host).__BTK__?.render as ThreeRenderService;
      const gl = service.renderer.getContext() as WebGL2RenderingContext;
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = String(gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as {
        TIME_ELAPSED_EXT: number;
        GPU_DISJOINT_EXT: number;
      } | null;
      const render = service.render.bind(service);
      const pace = service.pace.bind(service);
      const queries: WebGLQuery[] = [];
      const samples: { frameMs: number; submitMs: number; triangles: number; draws: number }[] = [];
      let last = 0;
      try {
        // Reset the resolution governor and keep it from changing pixel count during the study.
        service.pace = () => undefined;
        service.setQuality('low');
        service.setQuality('medium');
        if (timer) gl.getParameter(timer.GPU_DISJOINT_EXT);
        await new Promise<void>((resolve) => {
          let warmup = 12;
          service.render = () => {
            const start = performance.now();
            const query = timer && warmup <= 0 ? gl.createQuery() : null;
            if (query && timer) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
            render();
            if (query && timer) {
              gl.endQuery(timer.TIME_ELAPSED_EXT);
              queries.push(query);
            }
            if (warmup-- <= 0) {
              const submitMs = performance.now() - start;
              const { triangles, drawCalls } = service.stats();
              samples.push({ frameMs: start - last, submitMs, triangles, draws: drawCalls });
              if (samples.length === frames) resolve();
            }
            last = start;
          };
        });
        // Read the queries only after submission, without serializing every frame with readPixels.
        service.render = render;
        const end = queries.at(-1);
        const gpuMs: number[] = [];
        if (timer && end) {
          while (!gl.getQueryParameter(end, gl.QUERY_RESULT_AVAILABLE)) {
            if (gl.isContextLost()) throw new Error('Lost WebGL context');
            await new Promise(requestAnimationFrame);
          }
          if (gl.getParameter(timer.GPU_DISJOINT_EXT))
            throw new Error('GPU clock changed during measurement');
          for (const q of queries)
            gpuMs.push(Number(gl.getQueryParameter(q, gl.QUERY_RESULT)) / 1e6);
        }
        return {
          renderer,
          samples,
          gpuMs,
          error: gl.getError(),
          buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
          preset: service.quality.preset,
        };
      } finally {
        service.render = render;
        service.pace = pace;
        for (const query of queries) gl.deleteQuery(query);
      }
    },
    hardware ? 180 : 20,
  );

  const mean = (a: number[]) => a.reduce((sum, v) => sum + v, 0) / a.length;
  const times = report.samples.map((s) => s.frameMs).sort((a, b) => a - b);
  const summary = {
    fps: 1000 / mean(times),
    p95Ms: times[Math.ceil(times.length * 0.95) - 1],
    submitMs: mean(report.samples.map((s) => s.submitMs)),
    gpuMs: report.gpuMs.length ? mean(report.gpuMs) : null,
  };
  console.info(report.renderer, viewport, summary);
  await writeFile(
    info.outputPath('shader-timing.json'),
    JSON.stringify({ viewport, summary, ...report }, null, 2) + '\n',
  );
  expect(report.preset).toBe('medium');
  expect(report.buffer).toEqual([viewport.width, viewport.height]);
  expect(errors).toEqual([]);
  expect(report.error).toBe(0);
  expect(report.samples.every((s) => s.triangles > 0 && s.draws > 0 && s.frameMs > 0)).toBe(true);
  if (hardware)
    expect(report.renderer).not.toMatch(/swiftshader|llvmpipe|softpipe|software|basic render/i);
});
