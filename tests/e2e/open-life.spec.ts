import { expect, test } from './play';
import type { GameServices, Vec3 } from '../../src/contracts';
import type { OpenLife } from '../../src/wildlife';
import { drawLess, enter, face, grounds, prompt } from './field';

type Host = Window & { __BTK__?: GameServices & { openLife?: OpenLife } };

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
  expect(errors).toEqual([]);
});
