import type { Vec3 } from '../../src/contracts';
import { beforeAll, expect, it } from 'vitest';
import { Expedition } from '../../src/expedition/expedition';
import { type Ground, type Home } from '../../src/expedition/habitats';
import { relocate, touchdown, type Aim } from '../../src/expedition/sinking/journey';
import { land, type Site } from '../../src/expedition/sinking/landing';
import { sites } from '../../src/expedition/sinking/sites';
import { keptOpen } from '../../src/kept-open';
import { everything, plain } from '../../tools/terrain/home-sites';
import { readLand } from '../../tools/terrain/scatter/survey';

const bundle = everything();
const places: Site[] = sites.map(([x, y, z, over]) => ({ at: [x, y, z], over }));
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

const bus = { on: () => () => undefined, emit: () => undefined };
const near = (a: readonly number[], b: readonly number[]) => {
  a.forEach((value, i) => {
    expect(value).toBeCloseTo(b[i] ?? NaN, 5);
  });
};

/** A home with a dock and a vehicle in it, another that is parked, and a bag on its floor. */
function settled() {
  const kit = new Expedition(
    bundle,
    bus,
    () => 0,
    keptOpen(bundle, [0, 0]),
  );
  const { habitats, fleet, survival } = kit;
  const drawn = plain(habitats, true);
  const [first] = drawn.pieces;
  if (!first) throw new Error('No room');
  const dock = { ...first, id: 90, module: 'hab_dock', x: 0, z: 4, turn: 3 };
  const fits = places.flatMap((site) => {
    const found = land(habitats, { ...drawn, pieces: [...drawn.pieces, dock] }, site, ground);
    return found && !found.lost.length ? [{ site, saved: found.saved }] : [];
  });
  const [from, to] = [fits[0], fits.at(-1)];
  if (!from || !to || from === to) throw new Error('Nowhere for a dock');
  habitats.restore([from.saved]);
  const [home] = habitats.homes;
  const [berth] = habitats.berths();
  const definition = bundle.vehicles?.find(({ id }) => id === 'veh_manta') ?? bundle.vehicles?.[0];
  if (!home || !berth || !definition) throw new Error('Not there');
  const docked = fleet.launch({ definition, at: berth.at, heading: berth.heading, problem: null });
  const parked = fleet.launch({
    ...{ definition, heading: 1, problem: null },
    at: [berth.at[0] + 40, berth.at[1], berth.at[2]],
  });
  docked.cargo.add([{ item: 'itm_copper_wire', count: 2 }]);
  expect(docked.berth?.key).toBe(berth.key);
  expect(parked.berth).toBeNull();
  const wire = { item: 'itm_copper_wire', count: 4 };
  survival.bags = [
    { position: home.toWorld(0.5, 0, 0.5), items: [wire] },
    { position: home.toWorld(30, 0, 30), items: [wire] },
  ];
  return { ...{ kit, home, docked, parked }, down: { to: 'down', site: to.site } as const };
}
const goes = (kit: Expedition, home: Home, aim: Aim) => {
  const landing = touchdown(kit, home, aim, ground);
  if (!landing) throw new Error('It does not fit');
  const feet = home.toWorld(1, 0, 0.5);
  const done = relocate(kit, home, aim, landing, { feet, yaw: 0.4 });
  if (!done) throw new Error('It did not go');
  return done;
};

it('takes along what is docked and what lies on its floors, and nothing else', () => {
  const { kit, home, docked, parked, down } = settled();
  const { habitats, fleet, survival } = kit;
  const stays = [...parked.position];
  const was = { at: [...docked.position], origin: [...home.origin], heading: home.heading };
  const [, outside] = survival.bags.map(({ position }) => [...position]);

  const { home: below, rider } = goes(kit, home, down);
  expect(below.origin[1]).toBeLessThan(was.origin[1] ?? 0);
  const [berth] = habitats.berths();
  near(docked.position, berth?.at ?? []);
  expect(docked.berth?.key).toBe(berth?.key);
  expect(docked.cargo.count('itm_copper_wire')).toBe(2);
  expect(parked.position).toEqual(stays);
  near(survival.bags[0]?.position ?? [], below.toWorld(0.5, 0, 0.5));
  expect(survival.bags[1]?.position).toEqual(outside);
  near(rider.feet, below.toWorld(1, 0, 0.5));
  expect(rider.yaw - 0.4).toBeCloseTo(below.heading - was.heading, 6);

  // Loaded again, everything is where it was put.
  const saves = kit.saveProvider();
  const kept = saves.parse(JSON.parse(JSON.stringify(saves.capture())));
  saves.restore(kept);
  expect(JSON.parse(JSON.stringify(saves.capture()))).toEqual(JSON.parse(JSON.stringify(kept)));
  const [again] = habitats.homes;
  expect(again?.stood?.origin).toEqual(was.origin);
  const hull = fleet.vessels.find(({ id }) => id === docked.id);
  expect(hull?.berth?.key).toBe(berth?.key);

  if (!again || !hull) throw new Error('Lost in the save');
  const { home: back } = goes(kit, again, { to: 'back' });
  near(back.origin, was.origin);
  expect(back.stood ?? null).toBeNull();
  near(hull.position, was.at);
});
