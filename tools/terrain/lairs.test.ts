import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, expect, it } from 'vitest';
import type { DepositDefinition, Vec3 } from '../../src/contracts';
import type { Sea } from '../../src/wildlife/sea';
import { Temper } from '../../src/wildlife/temper';
import { carriedBack } from '../fragments/open-water';
import { dens, inside, type Den } from './scatter/dens';
import { unguarded } from './scatter/settled';
import { readLand } from './scatter/survey';

const folder = join(import.meta.dirname, '../../content/deposits');
const deposits = readdirSync(folder)
  .filter((file) => file.endsWith('.json'))
  .flatMap((file) => JSON.parse(readFileSync(join(folder, file), 'utf8')) as DepositDefinition[]);
// Where the sea carries everybody back, nobody could stay to take anything.
const lived = dens().filter(({ posts: [at] }) => at && !carriedBack(at[0], at[2]));

interface Lying {
  readonly id: string;
  readonly at: Vec3;
  readonly count: number;
}
/** What lies free, and what an animal has round it. */
const free: Lying[] = [];
const kept: Lying[] = [];
beforeAll(async () => {
  const land = await readLand();
  for (const { id, yields, sites } of deposits)
    for (const [i, [x, z, , below]] of sites.entries())
      (i < (unguarded[id] ?? Infinity) ? free : kept).push({
        id,
        at: [x, land.heightAt(x, z, below) ?? NaN, z],
        count: yields[0]?.count ?? 0,
      });
}, 30_000);

/** How much somebody can take without going far from here. */
const haul = ([x, y, z]: Vec3, all: readonly Lying[]) =>
  all
    .filter(({ at }) => Math.hypot(at[0] - x, at[1] - y, at[2] - z) < 7.5)
    .reduce((sum, { count }) => sum + count, 0);
const name = ({ habit, posts }: Den) => `${habit} at ${posts[0]?.join() ?? ''}`;

it('has more in the ground of a dangerous animal than nearly anywhere else as deep', () => {
  expect(lived.length).toBeGreaterThan(35);
  const usual = free.map(({ at }) => ({ y: at[1], much: haul(at, free) }));
  const all = [...free, ...kept];
  const poor = lived.flatMap((den) => {
    const mine = kept.filter(({ at }) => inside(den, at) < den.ground);
    if (mine.length < 9) return [name(den)];
    const best = Math.max(...mine.map(({ at }) => haul(at, all)));
    const level = mine[0]?.at[1] ?? 0;
    const like = usual.filter(({ y }) => Math.abs(y - level) < 12);
    const less = like.filter(({ much }) => much < best).length / like.length;
    return less < 0.85 ? [`${name(den)} beats only ${less.toFixed(2)}`] : [];
  });
  expect(poor).toEqual([]);
});

it('lays all of that where the animal minds it, and leaves the animal its own room', () => {
  const stray = kept
    .filter(
      ({ at }) => !lived.some((den) => inside(den, at) < den.ground && inside(den, at) > den.bare),
    )
    .map(({ id, at }) => `${id} at ${at.join()}`);
  expect(stray).toEqual([]);
});

it('keeps nothing there that does not lie free as high up', () => {
  const top = (all: readonly Lying[], id: string) =>
    Math.max(...all.filter((one) => one.id === id && one.at[1] < 0).map(({ at }) => at[1]));
  for (const id of new Set(kept.filter(({ at }) => at[1] < 0).map((one) => one.id)))
    expect(top(kept, id), id).toBeLessThan(top(free, id) + 2);
});

/** What becomes of somebody who works there quietly for as long as one breath lasts. */
function struck({ nature, posts: [post] }: Den, [x, y, z]: Vec3, held: number): boolean {
  if (!nature || !post) return false;
  const mind = new Temper(nature);
  const sea = {
    visitor: {
      ...{ near: true, position: [x, y + 1.2, z], velocity: [0, 0, 0], speed: 0.5, noise: 0 },
      ...{ craft: false, cover: 0, quiet: 1, held },
    },
    lamps: [],
    around: { sees: () => true, lures: [], whistles: [] },
  } as unknown as Sea;
  for (let i = 0; i < 24 * 20; i++) {
    mind.update(sea, 1 / 20, post, post);
    if (mind.act === 'rush') return true;
  }
  return false;
}

it('lets somebody take it who holds their breath, and seldom somebody who does not', () => {
  // The largest hunter is up in the water most of the time, and has to be watched for.
  const near = lived.filter(({ nature, habit }) => nature && habit !== 'haunts_walls');
  const spots = near.flatMap((den) =>
    kept.filter(({ at }) => inside(den, at) < den.ground).map(({ at }) => ({ den, at })),
  );
  expect(spots.length).toBeGreaterThan(200);
  expect(spots.filter(({ den, at }) => struck(den, at, 1))).toEqual([]);
  const caught = spots.filter(({ den, at }) => struck(den, at, 0)).length;
  expect(caught / spots.length).toBeGreaterThan(0.8);
});
