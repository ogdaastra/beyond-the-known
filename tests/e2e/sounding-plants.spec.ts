import { drawLess, enter } from './field';
import { expect, test, type Page } from './play';
import type { GameServices, Vec3 } from '../../src/contracts';
import { levels, ways, type LevelId } from '../../src/world/sounding/plan';

interface Drawn {
  readonly mesh: { readonly name: string; readonly visible: boolean };
}
/** As much of the planting as this looks at. */
interface Planted {
  readonly beds: readonly {
    readonly full: readonly Drawn[];
    readonly plain: readonly Drawn[];
  }[];
  readonly plots: readonly {
    readonly place: { readonly id: string } | null;
    readonly shown: readonly (Float32Array | null)[];
  }[];
}
type Host = Window & {
  __BTK__?: GameServices & { readonly scenery: Planted; readonly survival?: { step: () => void } };
};

const kinds: Readonly<Record<LevelId, readonly string[]>> = {
  fall: ['sandlace', 'windquill', 'rimeshelf', 'glassbeard', 'spillcup'],
  wood: ['downwood', 'tress', 'crozier', 'underleaf', 'gillshelf'],
  kilns: ['kilnpipe', 'clinker', 'saltlip', 'tinder', 'sootbell'],
  still: ['listener', 'boneflower', 'oozeball', 'oozefelt', 'plumbline'],
};

/** What is drawn of all that grows, once at least three kinds of these have come up. */
async function grown(page: Page, stand: Vec3, own: readonly string[]) {
  await page.evaluate((position) => {
    (window as Host).__BTK__?.bus.emit('debug:teleport-requested', { position });
  }, stand);
  const look = () =>
    page.evaluate(() =>
      (window as Host).__BTK__?.scenery.beds
        .filter(({ full, plain }) => [...full, ...plain].some(({ mesh }) => mesh.visible))
        .map(({ full }) => full[0]?.mesh.name.replace('scenery-', '') ?? ''),
    );
  await expect
    .poll(async () => (await look())?.filter((name) => own.includes(name)).length, {
      timeout: 30_000,
    })
    .toBeGreaterThan(2);
  return (await look()) ?? [];
}

const stands: readonly (readonly [LevelId, Vec3])[] = [
  ['fall', [60, -405, -520]],
  ['wood', [-110, -530, -590]],
  ['kilns', [-392, -640, -500]],
  ['still', [-190, -735, -575]],
];

test('every level grows its own plants, none of the others, and keeps its ways open', async ({
  page,
}) => {
  await page.setViewportSize({ width: 480, height: 270 });
  await enter(page);
  await drawLess(page);
  await page.evaluate(() => {
    // Nobody can breathe for long down there, and this is not about that.
    const survival = (window as Host).__BTK__?.survival;
    if (survival) survival.step = () => undefined;
  });
  for (const [id, stand] of stands) {
    const seen = await grown(page, stand, kinds[id]);
    // Those, and the dark and the light under them. The limit for a level is 40 draws.
    expect(
      seen.filter((name) => ![...kinds[id], 'hollows', 'halos'].includes(name)),
      id,
    ).toEqual([]);
  }
  const all = () =>
    page.evaluate(() =>
      ((window as Host).__BTK__?.scenery.plots ?? []).flatMap(({ place, shown }) =>
        place?.id.startsWith('sounding_')
          ? shown.flatMap((rows) =>
              Array.from({ length: (rows?.length ?? 0) / 16 }, (_, i) =>
                [12, 13, 14].map((at) => rows?.[16 * i + at] ?? NaN),
              ),
            )
          : [],
      ),
    );
  // The last of them come up between frames.
  await expect.poll(async () => (await all()).length, { timeout: 30_000 }).toBeGreaterThan(1000);
  const roots = await all();
  // Nothing stands in the way from one level to the next, or grows down into it.
  const inside = roots.filter(([x = 0, y = 0, z = 0]) =>
    ways
      .flat()
      .some(
        ([wx, wy, wz, half]) =>
          Math.hypot(x - wx, z - wz) < 0.6 * half && y > wy - 3 && y < wy + 0.5 * half,
      ),
  );
  expect(inside).toEqual([]);
  expect(
    roots.every(([, y = 0]) => levels.some(({ foot, roof }) => y > foot && y < roof + 30)),
  ).toBe(true);
});
