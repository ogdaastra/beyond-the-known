import { beforeEach, expect, it } from 'vitest';
import { moduleDefinitionSchema, type Vec3 } from '../contracts';
import { Airlock } from './airlock';
import { legsOf } from './habitat-legs';
import {
  Habitats,
  homeSchema,
  PIECE_LIMIT,
  TOO_CLOSE,
  type Aim,
  type Ground,
  type Home,
} from './habitats';

const files = import.meta.glob<unknown[]>('../../content/modules/*.json', {
  eager: true,
  import: 'default',
});
const modules = Object.values(files)
  .flat()
  .map((entry) => moduleDefinitionSchema.parse(entry));

let clock = 0;
/** Flat ground at `floor`, under the sea when that is below zero. */
const flat = (floor = 8, extra: Partial<Ground> = {}): Ground => ({
  heightAt: () => floor,
  depthAt: ([, y]) => Math.max(0, -y),
  blocked: () => false,
  sites: () => [],
  ...extra,
});
const aim = (eye: Vec3, at: Vec3, turns = 0): Aim => {
  const [x, y, z] = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]];
  const length = Math.hypot(x, y, z);
  return {
    eye,
    look: [x / length, y / length, z / length],
    feet: [eye[0], eye[1] - 1.6, eye[2]],
    reach: 9,
    turns,
  };
};
const make = (keep: ConstructorParameters<typeof Habitats>[3] = []) =>
  new Habitats(
    modules,
    () => 10,
    () => clock,
    keep,
  );
beforeEach(() => {
  clock = 0;
});

/** Aims, checks that nothing objects, and builds. */
function build(habitats: Habitats, id: string, look: Aim, ground = flat()) {
  const proposal = habitats.propose(habitats.module(id), look, ground);
  expect(proposal.problem, id).toBeNull();
  return habitats.add(proposal);
}
/** A room six metres ahead of the player, with the open side they are looking at. */
function first(habitats: Habitats, floor = 8) {
  const ground = flat(floor);
  const { home } = build(
    habitats,
    'hab_room',
    aim([0, floor + 1.6, 0], [6, floor, 0]),
    floor === 8 ? undefined : ground,
  );
  return { home, ground };
}
const portToward = (habitats: Habitats, home: Home, point: Vec3) => {
  const found = habitats
    .openPorts()
    .map(({ port }) => home.toWorld(port.x, 1.25, port.z))
    .sort(
      (a, b) =>
        Math.hypot(a[0] - point[0], a[2] - point[2]) - Math.hypot(b[0] - point[0], b[2] - point[2]),
    )[0];
  if (!found) throw new Error('No open side');
  return found;
};

it('starts a room on open ground with a side facing the player, and joins the next to it', () => {
  const habitats = make();
  const { home } = first(habitats);
  const eye: Vec3 = [home.origin[0] - 9, 9.6, 0];
  const side = portToward(habitats, home, eye);
  expect(side[2]).toBeCloseTo(0, 1);
  expect(home.origin[0] - side[0]).toBeCloseTo(3, 1);

  const { home: joined, piece } = build(habitats, 'hab_airlock', aim(eye, side));
  expect(joined).toBe(home);
  expect(habitats.homes).toHaveLength(1);
  const room = home.pieces[0];
  if (!room) throw new Error('No room');
  expect(habitats.neighbours(home, room)).toEqual([piece]);
  // The outer door ends up on the far side from the room.
  const [doorX] = home.toWorld(
    habitats.pose(home, piece).x + (habitats.pose(home, piece).x > 0 ? 1.4 : -1.4),
    0,
    0,
  );
  expect(doorX).toBeLessThan(side[0]);
  expect(habitats.openPorts()).toHaveLength(3);
});

it('hangs a charger on a wall, with a locker in the corner beside it', () => {
  const habitats = make();
  const { home } = first(habitats);
  const [x, y, z] = home.origin;
  const eye: Vec3 = [x, y + 1.6, z];
  const spots = new Set<number | null>();
  for (let i = 0; i < 8; i++) {
    const angle = (Math.PI / 4) * i + 0.39;
    const look = aim(eye, [x + 2.8 * Math.cos(angle), y + 1.4, z + 2.8 * Math.sin(angle)]);
    const { piece } = build(habitats, 'hab_charger', look);
    spots.add(piece.bay);
    const pose = habitats.pose(home, piece);
    // Its back is against a flat wall, and its front looks into the room.
    expect(Math.max(Math.abs(pose.x), Math.abs(pose.z))).toBeCloseTo(2.72);
    expect(pose.x * Math.cos(pose.angle) - pose.z * Math.sin(pose.angle)).toBeCloseTo(-2.72);
    const again = habitats.propose(habitats.module('hab_charger'), look, flat());
    expect(again.problem).toMatch(/hangs there already/);
  }
  expect(spots.size).toBe(8);
  build(habitats, 'hab_locker', aim(eye, [x + 2, y + 1, z + 2]));
  const outside = aim([x - 9, y + 1.6, z], [x, y + 1, z]);
  expect(habitats.propose(habitats.module('hab_charger'), outside, flat()).problem).toMatch(
    /wall of a room/,
  );

  const charger = home.pieces.find(({ module }) => module === 'hab_charger');
  if (!charger) throw new Error('No charger');
  charger.cells = [0.4, null, null, null];
  expect(habitats.hold(home, charger, [x - 9, y, z])).toMatch(/dry cells out/);
  const kept = homeSchema.parse(JSON.parse(JSON.stringify(habitats.capture()[0])));
  expect(kept.pieces.find(({ id }) => id === charger.id)?.cells).toEqual([0.4, null, null, null]);
});

it('says why a module cannot go somewhere', () => {
  const module = (habitats: Habitats, id: string) => habitats.module(id);
  const ahead = aim([0, 9.6, 0], [6, 8, 0]);
  const why = (id: string, ground: Ground, look = ahead, habitats = make()) =>
    habitats.propose(module(habitats, id), look, ground).problem;

  expect(why('hab_airlock', flat())).toMatch(/open side/);
  expect(why('hab_solar', flat())).toMatch(/closer to a home/);
  expect(why('hab_locker', flat())).toMatch(/inside one/);
  expect(why('hab_room', flat(8, { heightAt: (x) => (x > 6 ? -10 : 8) }))).toMatch(
    /too far for its legs/,
  );
  expect(why('hab_room', flat(8, { blocked: () => true }))).toMatch(/solid/);
  expect(why('hab_room', flat(8, { heightAt: () => null }))).toMatch(/not mapped/);
  expect(why('hab_room', flat(-120), aim([0, -118.4, 0], [6, -120, 0]))).toMatch(/pressure/);

  const guarded = make([{ at: [6, 0], radius: 3, reason: 'Not here.' }]);
  expect(why('hab_room', flat(), ahead, guarded)).toBe('Not here.');
  // It is stood off from the player, so aiming at the feet never traps anybody.
  const habitats = make();
  const near = habitats.propose(
    module(habitats, 'hab_room'),
    aim([0, 9.6, 0], [0.4, 8, 0]),
    flat(),
  );
  expect(near.problem).toBeNull();
  expect(near.origin[0]).toBeGreaterThan(4);
});

it('stands a room on long legs on a hillside, over the shallows, or wherever they look up to', () => {
  const room = (ground: Ground, look: Aim) => {
    const habitats = make();
    return habitats.propose(habitats.module('hab_room'), look, ground);
  };
  const ahead = aim([0, 9.6, 0], [6, 8, 0]);
  // Up a bank as steep as a stair, and far over the eyes of whoever builds it.
  const bank = (x: number) => 8 + Math.max(0, x - 3);
  const high = room(
    flat(8, { heightAt: (x, _z, below = Infinity) => (bank(x) > below ? null : bank(x)) }),
    ahead,
  );
  expect(high.problem).toBeNull();
  expect(high.origin[1]).toBeGreaterThan(bank(high.origin[0] + 3));
  // Half in the sea and half out of it is neither sealed nor dry, so it stands over it.
  const over = room(flat(-1.6), aim([0, 0, 0], [6, -1.6, 0]));
  expect(over.problem).toBeNull();
  expect(over.origin[1]).toBeCloseTo(0.5);
  expect(over.piece.depth).toBe(0);

  const raised = room(flat(), aim([0, 9.6, 0], [6, 12.6, 0]));
  expect(raised.problem).toBeNull();
  expect(raised.origin[1]).toBeGreaterThan(10);
  expect(room(flat(), aim([0, 9.6, 0], [6, 9.6, 0])).origin[1]).toBeCloseTo(8.3);
  const most = room(flat(), aim([0, 9.6, 0], [1, 40, 0]));
  expect(most.problem).toBeNull();
  expect(most.origin[1]).toBeLessThan(20.1);
});

it('has plants and loose stones make way, but nothing else that is solid', () => {
  const habitats = make();
  const look = aim([0, 9.6, 0], [6, 8, 0]);
  const asked: (boolean | undefined)[] = [];
  const blocked: Ground['blocked'] = (_at, _half, _angle, clears) => {
    asked.push(clears);
    return !clears;
  };
  expect(
    habitats.propose(habitats.module('hab_room'), look, flat(8, { blocked })).problem,
  ).toBeNull();
  expect(asked).toEqual([true]);
});

it('stands a machine in the yard on a slope, on the high side of it', () => {
  const habitats = make();
  const { home } = first(habitats);
  const [x, , z] = home.origin;
  const slope = flat(8, { heightAt: (_x, pz) => 8 + Math.max(0, pz - z - 4) });
  const { piece } = build(habitats, 'hab_solar', aim([x, 13.6, z + 12], [x, 11, z + 7]), slope);
  const [, y, at] = home.toWorld(piece.x, piece.y, piece.z);
  expect(y).toBeGreaterThan(8 + (at - z - 4) + 0.5);
  expect(legsOf(habitats, home, piece, slope).filter((leg) => leg)).toHaveLength(2);
  expect(legsOf(habitats, home, piece, flat(y - 0.02)).filter((leg) => leg)).toHaveLength(0);
});

it('stands each module as deep as its own walls allow', () => {
  const why = (id: string, floor: number) => {
    const habitats = make();
    const look = aim([0, floor + 1.6, 0], [6, floor, 0]);
    return habitats.propose(habitats.module(id), look, flat(floor)).problem;
  };
  for (const [id, holds, crushed] of [
    ['hab_room', -80, -95],
    ['hab_pod', -80, -95],
    // The one that is made for the bottom of everything.
    ['hab_bell', -745, -905],
    ['hab_deep_room', -745, -905],
  ] as const) {
    expect(why(id, holds), id).toBeNull();
    expect(why(id, crushed), id).toMatch(/pressure/);
  }
});

it('never builds on the player, over another module, or across an airlock door', () => {
  const habitats = make();
  const { home } = first(habitats);
  const eye: Vec3 = [home.origin[0] - 9, 9.6, 0];
  const side = portToward(habitats, home, eye);
  const beside: Vec3 = [side[0] - 1, 9.6, 0];
  expect(habitats.propose(habitats.module('hab_airlock'), aim(beside, side), flat()).problem).toBe(
    TOO_CLOSE,
  );
  build(habitats, 'hab_airlock', aim(eye, side));
  // A second room in front of the door would shut it in.
  const front = aim([side[0] - 11, 9.6, 0], [side[0] - 6.4, 8, 0]);
  expect(habitats.propose(habitats.module('hab_room'), front, flat()).problem).toMatch(
    /airlock|in the way/,
  );
});

it('turns a joined piece to its next opening, and a free one by degrees', () => {
  const habitats = make();
  const at = (turns: number) =>
    habitats.propose(habitats.module('hab_room'), aim([0, 9.6, 0], [6, 8, 0], turns), flat());
  expect(at(1).heading - at(0).heading).toBeCloseTo(Math.PI / 12);
  const { home } = first(habitats);
  const eye: Vec3 = [home.origin[0] - 9, 9.6, 0];
  const side = portToward(habitats, home, eye);
  const joined = [0, 1, 2, 3].map((turns) => {
    const { problem, piece } = habitats.propose(
      habitats.module('hab_junction'),
      aim(eye, side, turns),
      flat(),
    );
    expect(problem).toBeNull();
    return piece.turn;
  });
  expect(new Set(joined).size).toBe(4);
});

it('puts one fitting in each corner, from inside only', () => {
  const habitats = make();
  const { home } = first(habitats);
  const inside: Vec3 = [home.origin[0], home.origin[1] + 1.62, home.origin[2]];
  const corner = home.toWorld(1.77, 1, -1.77);
  build(habitats, 'hab_locker', aim(inside, corner));
  expect(home.storage.capacity).toBe(20);
  expect(habitats.propose(habitats.module('hab_bunk'), aim(inside, corner), flat()).problem).toBe(
    'That corner is taken.',
  );
  build(habitats, 'hab_bunk', aim(inside, home.toWorld(-1.77, 1, 1.77)));
  expect(home.pieces).toHaveLength(3);
});

it('makes, stores and shares power', () => {
  const habitats = make();
  const { home } = first(habitats);
  const { charge, capacity } = home.power;
  expect(charge).toBe(capacity);
  clock += 100;
  expect(home.power.charge).toBeLessThan(charge);
  clock += 100_000;
  expect(home.power.charge).toBe(0);

  const [x, , z] = home.origin;
  build(habitats, 'hab_solar', aim([x, 9.6, z + 12], [x, 8, z + 7]));
  expect(home.power.perSecond).toBeGreaterThan(0);
  clock += 100_000;
  expect(home.power.charge).toBe(home.power.capacity);
  const inside: Vec3 = [x, home.origin[1] + 1.62, z];
  build(habitats, 'hab_battery', aim(inside, home.toWorld(1.77, 1, -1.77)));
  // New cells arrive empty. Nothing is made out of nothing.
  expect(home.power.capacity).toBeGreaterThan(capacity);
  expect(home.power.charge).toBe(capacity);
});

it('makes solar power only while there is sun, and keeps what was made before', () => {
  const habitats = make();
  const { home } = first(habitats);
  const [x, , z] = home.origin;
  build(habitats, 'hab_solar', aim([x, 9.6, z + 12], [x, 8, z + 7]));
  const best = habitats.flow(home).made;
  habitats.shine(0.5);
  expect(habitats.flow(home).made).toBeCloseTo(best / 2);
  home.power.charge = 10;
  clock += 20;
  const before = home.power.charge;
  expect(before).toBeGreaterThan(10);
  habitats.shine(0);
  // Night falls. The cells hold what they have, and start to give it back.
  expect(home.power.charge).toBeCloseTo(before);
  expect(home.power.perSecond).toBeLessThan(0);
  clock += 60;
  expect(home.power.charge).toBeLessThan(before);
  habitats.shine(1);
  expect(home.power.perSecond).toBeGreaterThan(0);
  // Heat from below does not care what time it is.
  const tap = { module: 'hab_thermal', x: 0, y: 0, z: 0, turn: 0, host: null, bay: null, id: 9 };
  const noon = habitats.output({ ...tap, depth: 0 });
  habitats.shine(0);
  expect(habitats.output({ ...tap, depth: 0 })).toBe(noon);
});

it('can save a home with a locker in every corner that it is allowed to have', () => {
  const habitats = make();
  const { home } = first(habitats);
  const [room] = home.pieces;
  const [saved] = habitats.capture();
  if (!room || !saved) throw new Error('Not built');
  const most = Math.max(...modules.map(({ spaces }) => spaces));
  const locker = modules.find(({ spaces }) => spaces === most)?.id ?? '';
  const lockers = Array.from({ length: PIECE_LIMIT - 1 }, (_, i) => ({
    ...room,
    id: 100 + i,
    module: locker,
    host: room.id,
    bay: i % 4,
  }));
  habitats.restore([{ ...saved, pieces: [room, ...lockers] }]);
  for (const one of habitats.capture()) expect(homeSchema.safeParse(one).error).toBeUndefined();
});

it('leaves out a fitting for a corner that its room does not have, and keeps the home', () => {
  const habitats = make();
  const { home } = first(habitats);
  const [room] = home.pieces;
  if (!room) throw new Error('Not built');
  const [saved] = habitats.capture();
  if (!saved) throw new Error('Not saved');
  const bunk = { ...room, module: 'hab_bunk', host: room.id };
  const corners = [
    { ...bunk, id: 90, bay: 1 },
    { ...bunk, id: 91, bay: 40 },
  ];
  habitats.restore([{ ...saved, pieces: [...saved.pieces, ...corners] }]);
  const [back] = habitats.homes;
  expect(back?.pieces.map(({ id }) => id)).toEqual([room.id, 90]);
  for (const piece of back?.pieces ?? [])
    expect(() => back && habitats.pose(back, piece)).not.toThrow();
});

it('runs a long cable to an array far from home, and one line to a whole row of them', () => {
  const habitats = make();
  const { home } = first(habitats);
  const [x, , z] = home.origin;
  const out = (id: string, metres: number) =>
    habitats.propose(
      habitats.module(id),
      aim([x, 9.6, z + metres + 5], [x, 8, z + metres]),
      flat(8, { sites: () => [[x, z + metres]] }),
    );
  expect(out('hab_solar', 260).problem).toMatch(/250 metres/);
  // Only sunlight is worth going that far for.
  expect(out('hab_thermal', 60).problem).toMatch(/18 metres/);
  const idle = home.power.perSecond;
  const [near, far, further] = [10, 200, 206].map((metres) => {
    const plan = out('hab_solar', metres);
    expect(plan.problem).toBeNull();
    expect(plan.home).toBe(home);
    return habitats.add(plan).piece;
  });
  expect(home.power.perSecond).toBeGreaterThan(idle);
  if (!near || !far || !further) throw new Error('Not built');
  const wiring = habitats.wiring(home);
  expect(wiring.get(near)).toBe(home.pieces[0]);
  expect(wiring.get(far)).toBe(home.pieces[0]);
  expect(wiring.get(further)).toBe(far);
});

it('rewards a different place for each kind of power', () => {
  const habitats = make();
  const solar = { module: 'hab_solar', x: 0, y: 0, z: 0, turn: 0, host: null, bay: null, id: 1 };
  const shallow = habitats.output({ ...solar, depth: 0 });
  const deep = habitats.output({ ...solar, depth: 25 });
  const tap = habitats.output({ ...solar, module: 'hab_thermal', depth: 25 });
  expect(deep).toBeLessThan(shallow * 0.1);
  expect(tap).toBeGreaterThan(shallow);

  const { home } = first(habitats);
  const [x, , z] = home.origin;
  const look = aim([x, 9.6, z + 12], [x, 8, z + 7]);
  const module = habitats.module('hab_thermal');
  expect(habitats.propose(module, look, flat()).problem).toMatch(/vent/);
  const warm = flat(8, { sites: () => [[x + 2, z + 8]] });
  expect(habitats.propose(module, look, warm).problem).toBeNull();
});

it('holds on to rooms with somebody, something, or the only way out in them', () => {
  const habitats = make();
  const { home } = first(habitats);
  const eye: Vec3 = [home.origin[0] - 9, 9.6, 0];
  const lock = build(habitats, 'hab_airlock', aim(eye, portToward(habitats, home, eye))).piece;
  const room = home.pieces[0];
  if (!room) throw new Error('No room');
  const [x, y, z] = home.origin;
  const inside: Vec3 = [x, y, z];
  const away: Vec3 = [x - 12, 8, z];
  expect(habitats.hold(home, room, inside)).toBe('You are standing in it.');
  expect(habitats.hold(home, lock, inside)).toBe('That is your way out.');
  expect(habitats.hold(home, lock, away)).toBeNull();

  const store = build(
    habitats,
    'hab_locker',
    aim([x, y + 1.62, z], home.toWorld(1.77, 1, -1.77)),
  ).piece;
  expect(habitats.hold(home, room, away)).toBe('Take out what is inside first.');
  home.storage.add([{ item: 'itm_glass_sand', count: 3 }]);
  expect(habitats.hold(home, store, inside)).toBe('Empty the lockers first.');
  home.storage.remove([{ item: 'itm_glass_sand', count: 3 }]);
  expect(habitats.hold(home, store, inside)).toBeNull();
  habitats.remove(home, store);
  habitats.remove(home, lock);
  const panel = build(habitats, 'hab_solar', aim([x, 9.6, z + 12], [x, 8, z + 7])).piece;
  expect(habitats.hold(home, room, away)).toMatch(/wired/);
  habitats.remove(home, panel);
  habitats.remove(home, room);
  expect(habitats.homes).toHaveLength(0);
});

it('comes back from a save exactly as it was, less anything the game no longer has', () => {
  const habitats = make();
  const { home } = first(habitats);
  const inside: Vec3 = [home.origin[0], home.origin[1] + 1.62, home.origin[2]];
  build(habitats, 'hab_locker', aim(inside, home.toWorld(1.77, 1, -1.77)));
  home.storage.add([{ item: 'itm_glass_sand', count: 14 }]);
  clock = 40;
  const saved = homeSchema.array().parse(JSON.parse(JSON.stringify(habitats.capture())));

  clock = 5000;
  const again = make();
  again.restore(saved);
  expect(again.capture()).toEqual(saved);
  expect(again.homes[0]?.power.charge).toBeCloseTo(saved[0]?.charge ?? -1);
  // Building goes on with new numbers, never a used one.
  const ids = again.homes[0]?.pieces.map(({ id }) => id);
  expect(new Set(ids).size).toBe(ids?.length);

  const older = make();
  older.restore(
    saved.map((entry) => ({
      ...entry,
      pieces: entry.pieces.map((piece) =>
        piece.module === 'hab_locker' ? { ...piece, module: 'hab_gone' } : piece,
      ),
    })),
  );
  expect(older.homes[0]?.pieces).toHaveLength(1);
});

it('knows the air inside from the water at the cut corners and above the roof', () => {
  const habitats = make();
  const { home } = first(habitats, -20);
  expect(habitats.wet(home)).toBe(true);
  const at = (x: number, y: number, z: number) => habitats.roomAt(home.toWorld(x, y, z));
  expect(at(0, 1.6, 0)?.home).toBe(home);
  expect(at(2.9, 1.6, 0)).not.toBeNull();
  expect(at(2.8, 1.6, 2.8)).toBeNull();
  expect(at(0, 3, 0)).toBeNull();
  expect(at(0, -0.4, 0)).toBeNull();
  // Leave the surface shut out: a room on the sea bed takes an airlock without a ramp.
  const eye: Vec3 = [home.origin[0] - 9, -18.4, 0];
  build(habitats, 'hab_airlock', aim(eye, portToward(habitats, home, eye)), flat(-20));
});

it('keeps one airlock door shut at all times under water, with or without power', () => {
  for (const powered of [true, false]) {
    const lock = new Airlock(true);
    expect(lock.flooded).toBe(true);
    for (const [door, water] of [
      ['inner', 0],
      ['outer', 1],
    ] as const) {
      expect(lock.cycle()).toBe(true);
      expect(lock.cycle(), 'ignores a second press').toBe(false);
      let seconds = 0;
      while (lock.moving && seconds < 60) {
        lock.step(0.05, { powered });
        seconds += 0.05;
        expect(Math.min(lock.inner, lock.outer)).toBe(0);
        if (lock.inner > 0) expect(lock.water).toBe(0);
        if (lock.outer > 0) expect(lock.water).toBe(1);
      }
      expect(lock[door]).toBe(1);
      expect(lock.water).toBe(water);
      expect(seconds).toBeLessThan(powered ? 4 : 11);
    }
  }
});

it('waits for whoever is standing in the doorway', () => {
  const lock = new Airlock(true);
  lock.cycle();
  for (let i = 0; i < 40; i++) lock.step(0.1, { powered: true, inDoorway: true });
  expect(lock.outer).toBe(1);
  for (let i = 0; i < 40; i++) lock.step(0.1, { powered: true });
  expect(lock.inner).toBe(1);
});

it('opens for anybody on land', () => {
  const lock = new Airlock(false);
  expect(lock.cycle()).toBe(false);
  for (let i = 0; i < 10; i++)
    lock.step(0.1, { powered: true, near: { inner: false, outer: true } });
  expect([lock.inner, lock.outer, lock.flooded]).toEqual([0, 1, false]);
});

it('puts a dock where a vehicle can reach it, and keeps the way in to it clear', () => {
  const habitats = make();
  const { home, ground } = first(habitats, -14);
  const eye: Vec3 = [home.origin[0] - 9, -12.4, 0];
  const side = portToward(habitats, home, eye);
  const why = (waters: Ground) =>
    habitats.propose(habitats.module('hab_dock'), aim(eye, side), waters).problem;
  expect(why(flat(-14, { heightAt: (x) => (x < side[0] - 4 ? -11 : -14) }))).toMatch(/too high/);
  expect(why(flat(-14, { depthAt: () => 0 }))).not.toBeNull();
  // Only the water that the hull will lie in is obstructed.
  expect(why(flat(-14, { blocked: ([x]) => x < side[0] - 4.5 }))).toMatch(/open water/);

  const { piece } = build(habitats, 'hab_dock', aim(eye, side), ground);
  const [berth] = habitats.berths();
  if (!berth) throw new Error('No berth');
  // The hull lies beyond the hatch with its nose turned to the room.
  expect(berth.at[0]).toBeLessThan(side[0] - 5);
  expect(berth.at[2]).toBeCloseTo(side[2], 3);
  expect(-Math.sin(berth.heading)).toBeCloseTo(1, 3);
  expect(habitats.roomAt(berth.step)).not.toBeNull();
  expect(habitats.roomAt(berth.at)).toBeNull();

  // It charges until somebody switches that off, and a save remembers it.
  expect(berth.charges?.()).toBe(true);
  piece.uncharged = true;
  expect(berth.charges?.()).toBe(false);
  const again = make();
  again.restore(habitats.capture().map((one) => homeSchema.parse(one)));
  expect(again.berths()[0]?.charges?.()).toBe(false);

  expect(habitats.hold(home, piece, [0, 0, 0])).toBeNull();
  habitats.docked = (key) => key === berth.key;
  expect(habitats.hold(home, piece, [0, 0, 0])).toMatch(/Move the vehicle/);

  // Nothing else may stand in the berth, whatever it is joined to.
  const over = habitats.propose(
    habitats.module('hab_floodlight'),
    aim([berth.at[0] - 5, -12.4, 1], [berth.at[0], -14, 0.4]),
    ground,
  );
  expect(over.problem).toMatch(/needs that space to dock/);
});

it('dates what is built, and guesses the age of what an old save holds', () => {
  const habitats = make();
  const { home } = first(habitats);
  const eye: Vec3 = [home.origin[0] - 9, 9.6, 0];
  build(habitats, 'hab_corridor', aim(eye, portToward(habitats, home, eye)));
  habitats.date(500, 400);
  expect(home.pieces.map(({ since }) => since)).toEqual([500, 500]);
  const saved = habitats.capture().map((one) => homeSchema.parse(one));
  expect(saved[0]?.pieces[1]?.since).toBe(500);

  // The first home is the oldest, and in each the first room is.
  const old = (more: number) =>
    saved.map((one) => ({
      ...{ ...one, id: one.id + more },
      pieces: one.pieces.map((piece) => ({ ...piece, since: undefined })),
    }));
  const later = make();
  later.restore([...old(0), ...old(1)]);
  later.date(9000, 30000);
  const [a = [], b = []] = later.homes.map(({ pieces }) => pieces.map(({ since = NaN }) => since));
  expect(a[0]).toBeLessThan(a[1] ?? NaN);
  expect(a[0]).toBeLessThan(b[0] ?? NaN);
  // Played for longer than its sky knows of, so that some of it is from before the first hour.
  expect(a[0]).toBeLessThan(0);
  expect(Math.max(...a, ...b)).toBeLessThan(9000);
  // What was guessed once stays.
  const again = make();
  again.restore(later.capture().map((one) => homeSchema.parse(one)));
  again.date(20000, 50000);
  expect(again.homes[0]?.pieces.map(({ since }) => since)).toEqual(a);
});

/** A room with a passage on the side towards the player, and a window at the end of that. */
function wing() {
  const habitats = make();
  const { home } = first(habitats);
  const [x, , z] = home.origin;
  const join = (id: string, from: number, at: number) =>
    build(habitats, id, aim([x + from, 9.6, z], [x + at, 9.5, z])).piece;
  const passage = join('hab_corridor', -11, -3);
  const pane = join('hab_window', -14, -7);
  const at = (px: number, y: number, pz: number): Vec3 => [x + px, home.origin[1] + y, z + pz];
  const put = (id: string, from: Vec3, to: Vec3, turns = 0) =>
    habitats.propose(habitats.module(id), aim(from, to, turns), flat());
  return { habitats, home, passage, pane, at, put };
}

it('stands small things in a passage, against the wall, while there is a way past them', () => {
  const { habitats, home, passage, at, put } = wing();
  const tape = put('hab_tape', at(-3.6, 1.6, 0), at(-5, 0, 0.95));
  expect(tape.problem).toBeNull();
  expect(tape.piece.host).toBe(passage.id);
  expect(Math.abs(tape.pose.z)).toBeCloseTo(0.72, 1);
  habitats.add(tape);
  // The same again across from it would leave a gap that is too narrow for anybody.
  expect(put('hab_tape', at(-3.6, 1.6, 0), at(-5, 0, -0.95)).problem).toBeNull();
  const wide = put('hab_armchair', at(-3.4, 1.6, 0), at(-5, 0, -0.95));
  expect(wide.problem).toMatch(/get past/);
  expect(home.pieces).toHaveLength(4);
});

it('stands a tape player up on a window seat, and nothing in a doorway', () => {
  const { habitats, home, pane, at, put } = wing();
  const tape = put('hab_tape', at(-7.4, 1.6, 0), at(-8.6, 0.42, 0.5));
  expect(tape.problem).toBeNull();
  expect(tape.piece.host).toBe(pane.id);
  expect(tape.pose.y).toBeCloseTo(0.42);
  habitats.add(tape);
  const kept = homeSchema.parse(JSON.parse(JSON.stringify(habitats.capture()[0])));
  expect(kept.pieces.at(-1)?.y).toBeCloseTo(0.42);
  expect(put('hab_pot', at(-1, 1.6, 0), at(-2.5, 0, 0)).problem).toMatch(/get past/);
  expect(put('hab_pot', at(-1, 1.6, 0), at(-2.4, 0, 1.3)).problem).toBeNull();
  expect(home.pieces).toHaveLength(4);
});

it('stands a fitting anywhere on the floor, or in the corner that is aimed at', () => {
  const { habitats, home, at, put } = wing();
  const free = put('hab_locker', at(-1.6, 1.6, 0), at(0.6, 0, 0));
  expect(free.problem).toBeNull();
  expect(free.piece.bay).toBeNull();
  const { piece } = habitats.add(free);
  expect(habitats.pose(home, piece).x).toBeCloseTo(free.pose.x);
  expect(put('hab_bunk', at(-1.6, 1.6, 0), at(1.77, 1, 1.77)).piece.bay).not.toBeNull();
});
