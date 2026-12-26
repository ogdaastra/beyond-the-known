import { drawLess, enter, look, putDown, type Host } from './field';
import { expect, test, type Page } from './play';
import type { Vec3 } from '../../src/contracts';

interface Growing {
  about(
    at: { readonly x: number; readonly y: number; readonly z: number },
    metres: number,
  ): readonly {
    readonly kind: { readonly name: string; readonly size: readonly [number, number] };
    readonly rows: Float32Array;
    readonly count: number;
  }[];
}

/** The nearest plant that is worth a scan, a little below its middle. */
const plant = (page: Page) =>
  page.evaluate(() => {
    const game = (window as Host).__BTK__ as
      (NonNullable<Host['__BTK__']> & { readonly scenery: Growing }) | undefined;
    if (!game) throw new Error('No game');
    const { position: eye } = game.render.camera;
    let best: { name: string; at: Vec3; far: number } | null = null;
    for (const { kind, rows, count } of game.scenery.about(eye, 8))
      for (let i = 0; i < count; i++) {
        const [x = 0, y = 0, z = 0] = rows.subarray(i * 16 + 12);
        const high = Math.hypot(...rows.subarray(i * 16 + 4, i * 16 + 7));
        const far = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
        if (high < 0.4 || far < 1.8 || far > 7) continue;
        if (far < (best?.far ?? Infinity))
          best = { name: kind.name, at: [x, y + 0.3 * high, z], far };
      }
    return best;
  });

test('a large plant can be scanned the first time, and that kind never again', async ({ page }) => {
  await enter(page);
  await drawLess(page);
  await page.evaluate(() => {
    const { dataset } = document.body;
    (window as Host).__BTK__?.bus.on('interaction:focus-changed', ({ target }) => {
      dataset['aimed'] = target ?? '';
    });
  });
  const aimed = () => page.evaluate(() => document.body.dataset['aimed'] ?? '');
  const known = () =>
    page.evaluate(
      () =>
        (window as Host).__BTK__?.discovery
          .recordedDiscoveries()
          .map(({ discovery }) => String(discovery))
          .filter((id) => id.startsWith('plant_')) ?? [],
    );
  // Nothing but grass and small things grows right at the landing.
  await putDown(page, [15.2, 9.5, 69], 1.5);
  await expect.poll(async () => (await plant(page))?.name, { timeout: 30_000 }).toBeTruthy();
  const first = await plant(page);
  if (!first) throw new Error('Nothing grows here');
  await look(page, first.at);
  // Another may stand in front of it, and any will do.
  await expect.poll(aimed).toMatch(/^growing_plant_/);
  const id = (await aimed()).replace('growing_', '');
  await page.keyboard.down('q');
  await expect.poll(known).toContain(id);
  await page.keyboard.up('q');
  // Whatever is offered from here on is of another kind.
  await expect.poll(aimed).not.toBe(`growing_${id}`);
});
