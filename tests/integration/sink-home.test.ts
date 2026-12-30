import type { Vec3 } from '../../src/contracts';
import { beforeAll, describe, expect, it } from 'vitest';
import { Habitats, homeSchema, type Ground, type HomeSave } from '../../src/expedition/habitats';
import { offers } from '../../src/expedition/sinking/choices';
import {
  depthOf,
  land,
  rating,
  regained,
  salvaged,
  standing,
  type Site,
} from '../../src/expedition/sinking/landing';
import { sites } from '../../src/expedition/sinking/sites';
import { keptOpen } from '../../src/kept-open';
import { everything, large, plain } from '../../tools/terrain/home-sites';
import { readLand } from '../../tools/terrain/scatter/survey';

const bundle = everything();
const places: Site[] = sites.map(([x, y, z, over]) => ({ at: [x, y, z], over }));
const items = new Map((bundle.items ?? []).map((item) => [item.id, item]));
const stack = (item: string) => items.get(item)?.stack ?? 1;
let ground: Ground;
beforeAll(async () => {
  const bed = await readLand();
  ground = {
    heightAt: bed.heightAt.bind(bed),
    depthAt: ([, y]: Vec3) => Math.max(0, -y),
    blocked: () => false,
    sites: () => [],
  };
}, 60_000);

const fresh = () => new Habitats(bundle.modules ?? [], stack, () => 0, keptOpen(bundle, [0, 0]));
/** A home that stands somewhere, with things in its lockers. */
function settled(
  depth: number,
  make: typeof plain = plain,
): { habitats: Habitats; saved: HomeSave } {
  const habitats = fresh();
  for (const site of places) {
    if (-site.at[1] < depth) continue;
    const found = land(habitats, make(habitats, true), site, ground);
    if (!found || found.lost.length) continue;
    const saved: HomeSave = {
      ...found.saved,
      title: 'The old place',
      charge: 21,
      storage: [{ item: 'itm_copper_wire', count: 3 }, null, null],
    };
    habitats.restore([saved]);
    const [home] = habitats.homes;
    if (!home) throw new Error('It is not there');
    return { habitats, saved: habitats.save(home) };
  }
  throw new Error('Nowhere to begin');
}

describe('the places where a home can come down', () => {
  it('has room for a home and its yard in every one of them', () => {
    const habitats = fresh();
    for (const site of places) {
      const landing = land(habitats, plain(habitats, site.at[1] < -85), site, ground);
      expect(landing?.lost, site.at.join()).toEqual([]);
      if (!landing) continue;
      expect(habitats.misfit(landing.saved, ground, [])).toBeNull();
      // The whole of it is under water, with its floor off the ground.
      const top = landing.saved.origin[1] + 3.5;
      expect(top).toBeLessThan(-5);
      expect(landing.saved.origin[1]).toBeGreaterThan(site.at[1]);
    }
  });

  it('has some at every step down, so that each deeper suit opens another', () => {
    const depths = places.map(({ at }) => -at[1]);
    for (const [from, to] of [
      [14, 28],
      [28, 60],
      [60, 90],
      [90, 140],
      [200, 330],
      [330, 560],
      [560, 690],
      [690, 820],
    ] as const)
      expect(
        depths.some((d) => d >= from && d < to),
        `${String(from)} m`,
      ).toBe(true);
  });

  it('has room for a large home at more than one depth', () => {
    const habitats = fresh();
    const wide = places.filter((site) => land(habitats, large(habitats, true), site, ground));
    expect(new Set(wide.map(({ at }) => Math.floor(-at[1] / 100))).size).toBeGreaterThan(3);
  });
});

describe('moving a whole home', () => {
  const ask = (habitats: Habitats, deepest: number) => ({
    ...{ habitats, sites: places, deepest },
    ground: () => Promise.resolve(ground),
    worth: () => 1,
  });

  it('offers only deeper places, shallowest first, and none past what it can bear', async () => {
    const { habitats, saved } = settled(20);
    const now = depthOf(habitats, saved.pieces);
    const found = await offers(ask(habitats, 330), saved);
    expect(found.length).toBe(3);
    const depths = found.map(({ depth }) => depth);
    expect([...depths].sort((a, b) => a - b)).toEqual(depths);
    for (const depth of depths) {
      expect(depth).toBeGreaterThan(now + 6);
      expect(depth).toBeLessThanOrEqual(330);
    }
    expect(await offers(ask(habitats, 12), saved)).toEqual([]);
    // Ordinary rooms do not go where they would be crushed, whatever is asked for.
    const weak = plain(habitats, false);
    expect(rating(habitats, weak.pieces).metres).toBe(90);
    for (const { depth } of await offers(ask(habitats, 900), { ...weak, origin: saved.origin }))
      expect(depth).toBeLessThanOrEqual(90);
  });

  it('keeps everything in it, goes back by the same number, and can be saved', async () => {
    const { habitats, saved } = settled(20, large);
    const before = JSON.stringify(habitats.capture());
    const [offer] = await offers(ask(habitats, 900), saved);
    if (!offer) throw new Error('No offer');
    // Asking changes nothing.
    expect(JSON.stringify(habitats.capture())).toBe(before);
    const home = habitats.move({
      ...salvaged(habitats, offer, stack),
      stood: standing(habitats, saved),
    });
    if (!home) throw new Error('It did not move');
    expect(habitats.homes).toEqual([home]);
    const now = habitats.save(home);
    expect(homeSchema.parse(JSON.parse(JSON.stringify(now)))).toEqual(now);
    expect([now.id, now.title, now.charge]).toEqual([saved.id, saved.title, saved.charge]);
    expect(now.storage.slice(0, 1)).toEqual(saved.storage.slice(0, 1));
    expect(now.pieces.map(({ id }) => id)).toEqual(saved.pieces.map(({ id }) => id));
    // And back up again, to the very spot.
    const back = now.stood && regained(habitats, now, now.stood, ground);
    if (!back) throw new Error('No way back');
    expect(back.lost).toEqual([]);
    expect(back.saved.origin).toEqual(saved.origin);
    expect(back.saved.heading).toBe(saved.heading);
    for (const [i, piece] of back.saved.pieces.entries()) {
      const was = saved.pieces[i];
      if (!was) throw new Error('One piece too many');
      for (const key of ['x', 'y', 'z', 'turn', 'depth'] as const)
        expect(piece[key]).toBeCloseTo(was[key], 6);
    }
  });

  it('puts what a lost machine was made of into the lockers, however full they are', () => {
    const { habitats, saved } = settled(20);
    const full = {
      ...saved,
      storage: Array.from({ length: 3 }, () => ({ item: 'itm_power_cell', count: 1, charge: 1 })),
    };
    const lost = saved.pieces.filter(({ module }) => module === 'hab_turbine');
    expect(lost.length).toBe(1);
    const after = salvaged(habitats, { saved: full, lost }, stack);
    expect(after.storage.slice(0, 3)).toEqual(full.storage);
    const held = new Map<string, number>();
    for (const slot of after.storage.slice(3)) {
      if (!slot) continue;
      expect(slot.count).toBeLessThanOrEqual(stack(slot.item));
      held.set(slot.item, (held.get(slot.item) ?? 0) + slot.count);
    }
    const [piece] = lost;
    expect(Object.fromEntries(held)).toEqual(
      Object.fromEntries(
        (piece ? habitats.cost(piece) : []).map(({ item, count }) => [item, count]),
      ),
    );
    const home = habitats.move(after);
    expect(home && habitats.save(home).storage).toEqual(after.storage);
  });
});
