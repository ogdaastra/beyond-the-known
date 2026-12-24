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

  // And beside one that wants to be left alone, which says so before it does anything.
  const home = await grounds(page, 'city_cleftjaw');
  await page.evaluate(() => {
    const heard: string[] = [];
    Object.assign(window, { heard });
    (window as Host).__BTK__?.bus.on('audio:cue', ({ cue }) => heard.push(cue));
  });
  await face(page, [home[0] + 3.4, home[1] + 2.4, home[2] + 4], home);
  await expect
    .poll(
      () =>
        page.evaluate(
          ([x, z]) => {
            const game = (window as Host).__BTK__;
            const one = game?.giantLife?.cleftjaws.find(({ home: h }) => h[0] === x && h[2] === z);
            const shown = game?.render.scene.getObjectByName('giant-cleftjaw')?.visible;
            return shown ? one?.temper.mood : 'not drawn';
          },
          [home[0], home[2]] as const,
        ),
      { timeout: 30000, intervals: [100] },
    )
    .toBe('warning');
  // The roar comes once, and after the signs.
  const heard = () => page.evaluate(() => (window as Window & { heard?: string[] }).heard ?? []);
  await expect.poll(heard, { timeout: 30000, intervals: [100] }).toContain('cleft_roar');
  const cues = await heard();
  expect(cues.indexOf('cleft_warn')).toBeLessThan(cues.indexOf('cleft_roar'));
  expect(errors).toEqual([]);
});
