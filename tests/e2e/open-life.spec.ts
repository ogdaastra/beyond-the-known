import { expect, test } from './play';
import type { GameServices, Vec3 } from '../../src/contracts';
import type { GiantLife, OpenLife } from '../../src/wildlife';
import { drawLess, enter, face, grounds, prompt } from './field';

type Host = Window & { __BTK__?: GameServices & { openLife?: OpenLife; giantLife?: GiantLife } };

test('the open sea has animals in it, and one of them can be scanned', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 640, height: 360 });
  await enter(page);
  await drawLess(page);
  await page.evaluate(() => {
    const game = (window as Host).__BTK__;
    if (game?.survival) Object.assign(game.survival, { step: () => undefined });
  });
  const shown = () =>
    page.evaluate(() =>
      ['picker', 'drover'].filter((name) => {
        const mesh = (window as Host).__BTK__?.render.scene.getObjectByName(`open-${name}`);
        return !!mesh?.visible && 'count' in mesh && Number(mesh.count) > 0;
      }),
    );
  // Only what is in front of somebody is drawn, and none of them stays where it is.
  const [x, y, z] = await grounds(page, 'basin_picker', 3);
  await face(page, [x, y + 4, z - 26], [x + 6, y + 3, z]);
  const met = new Set<string>();
  await expect
    .poll(
      async () => {
        for (const one of await shown()) met.add(one);
        return met.size;
      },
      { timeout: 40000 },
    )
    .toBe(2);

  // Up to one of the herd, from the side, and slowly enough.
  const at = await page.evaluate(() => {
    const herd = (window as Host).__BTK__?.openLife?.pastures[2];
    const [one] = herd?.each ?? [];
    if (!one) throw new Error('No herd');
    return [...one.rover.position] as Vec3;
  });
  await face(page, [at[0] + 3.4, at[1] + 1.4, at[2] + 3.4], at);
  await expect(prompt(page)).toContainText('scan', { timeout: 60000 });
  await page.keyboard.down('q');
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const journal = (window as Host).__BTK__?.discovery;
          return journal?.isRecorded(
            'ruins_thatchbacks' as Parameters<typeof journal.isRecorded>[0],
          );
        }),
      { timeout: 60000 },
    )
    .toBe(true);
  await page.keyboard.up('q');

  // And beside something much larger, which goes on its way.
  const giant = () =>
    page.evaluate(() => {
      const [one] = (window as Host).__BTK__?.giantLife?.hoopbacks ?? [];
      if (!one) throw new Error('No giant');
      const drawn: boolean[] = [];
      (window as Host).__BTK__?.render.scene.traverse(({ name, visible }) => {
        if (name === 'giant-hoopback') drawn.push(visible);
      });
      return { at: [...one.position] as Vec3, drawn };
    });
  const { at: before, drawn } = await giant();
  expect(drawn).toHaveLength(3);
  await face(page, [before[0] + 9, before[1] + 2, before[2] + 9], before);
  await expect.poll(async () => (await giant()).drawn[0], { timeout: 20000 }).toBe(true);
  await expect
    .poll(
      async () => {
        const { at: now } = await giant();
        return Math.hypot(now[0] - before[0], now[2] - before[2]);
      },
      { timeout: 40000 },
    )
    .toBeGreaterThan(1);
  expect(errors).toEqual([]);
});
