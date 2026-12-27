import { expect, it } from 'vitest';
import { moduleDefinitionSchema, type Vec3 } from '../contracts';
import { legsOf } from './habitat-legs';
import { SLOPE, STAIRS, STOREY } from './habitat-shapes';
import { Habitats, homeSchema, type Aim, type Ground, type Home, type KeepOut } from './habitats';

const files = import.meta.glob<unknown[]>('../../content/modules/habitat.json', {
  eager: true,
  import: 'default',
});
const modules = Object.values(files)
  .flat()
  .map((entry) => moduleDefinitionSchema.parse(entry));

const FLOOR = 8;
const land = (heightAt: Ground['heightAt'] = () => FLOOR, extra: Partial<Ground> = {}): Ground => ({
  heightAt,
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

/** A first room at the origin of its own frame, seven metres along +X from the player. */
function begin(ground = land(), keepOuts: readonly KeepOut[] = []) {
  const habitats = new Habitats(
    modules,
    () => 10,
    () => 0,
    keepOuts,
  );
  const proposal = habitats.propose(
    habitats.module('hab_room'),
    aim([0, FLOOR + 1.6, 0], [6, FLOOR, 0]),
    ground,
  );
  expect(proposal.problem).toBeNull();
  const { home } = habitats.add(proposal);
  return { habitats, home };
}
/** What would be built at an opening of the habitat, given in its own frame. */
function at(
  habitats: Habitats,
  home: Home,
  module: string,
  port: Vec3,
  ground = land(),
  turns = 0,
) {
  const [x, y, z] = port;
  const length = Math.hypot(x, z) || 1;
  const eye = home.toWorld(x + (x / length) * 6, y + 1.6, z + (z / length) * 6);
  return habitats.propose(
    habitats.module(module),
    aim(eye, home.toWorld(x, y + 1.25, z), turns),
    ground,
  );
}
const heights = (habitats: Habitats, home: Home, id: number) => {
  const piece = home.pieces.find((other) => other.id === id);
  if (!piece) throw new Error('No such piece');
  return habitats.ports(piece).map(({ y }) => Math.round(y * 100) / 100);
};

it('climbs where the ground is in the way and goes down where it falls', () => {
  const { habitats, home } = begin();
  const [ox] = home.origin;
  for (const [module, rise] of [
    ['hab_slope', SLOPE],
    ['hab_stairs', STAIRS],
    ['hab_shaft', STOREY],
  ] as const) {
    const level = at(habitats, home, module, [3, 0, 0]);
    expect(level, module).toMatchObject({ problem: null, way: 'up' });
    expect(level.piece.y).toBe(0);
    // Beyond the room the ground drops away by five metres.
    const cliff = land((x) => (x > ox + 2.95 ? FLOOR - 5 : FLOOR));
    const falling = at(habitats, home, module, [3, 0, 0], cliff);
    expect(falling, module).toMatchObject({ problem: null, way: 'down' });
    expect(falling.piece.y).toBeCloseTo(-rise);
    // One press goes the other way.
    expect(at(habitats, home, module, [3, 0, 0], cliff, 1)).toMatchObject({
      problem: null,
      way: 'up',
    });
    expect(at(habitats, home, module, [3, 0, 0], land(), 1).problem).toMatch(/ground is in the/);
  }
});

it('measures a sloping floor against the ground under each part of it', () => {
  const { habitats, home } = begin();
  const [ox] = home.origin;
  // A bank one in four stays just below the slope, and would bury a level corridor.
  const bank = land((x) => FLOOR + Math.max(0, Math.min(1, (x - ox - 3.4) * 0.25)));
  expect(at(habitats, home, 'hab_slope', [3, 0, 0], bank).problem).toBeNull();
  expect(at(habitats, home, 'hab_corridor', [3, 0, 0], bank).problem).toMatch(/ground is in the/);
  const steep = land((x) => FLOOR + Math.max(0, x - ox - 3.4));
  expect(at(habitats, home, 'hab_slope', [3, 0, 0], steep).problem).toMatch(/ground is in the/);
  // Eighteen metres of nothing is more than any leg can span.
  const drop = land((x) => (x > ox + 3.05 ? FLOOR - 18 : FLOOR));
  expect(at(habitats, home, 'hab_corridor', [3, 0, 0], drop).problem).toMatch(/too far for its/);
});

it('joins rooms on the new level, and one room over another', () => {
  const { habitats, home } = begin();
  const stairs = habitats.add(at(habitats, home, 'hab_stairs', [3, 0, 0])).piece;
  expect(heights(habitats, home, stairs.id)).toEqual([0, STAIRS]);
  const upper = habitats.add(at(habitats, home, 'hab_room', [8, STAIRS, 0])).piece;
  expect(upper.y).toBe(STAIRS);
  expect(habitats.neighbours(home, stairs).map(({ id }) => id)).toEqual([1, upper.id]);

  // A shaft on another side carries a room that stands over the first one.
  const shaft = habitats.add(at(habitats, home, 'hab_shaft', [0, 0, 3])).piece;
  const open = habitats
    .openPorts()
    .filter(({ port }) => port.y === STOREY && port.x === 0 && port.z === 3);
  expect(open).toHaveLength(1);
  const over = habitats.propose(
    habitats.module('hab_room'),
    // From the landing, looking back over the roof of the first room.
    aim(home.toWorld(0, STOREY + 1.6, 7.5), home.toWorld(0, STOREY + 1.25, 3)),
    land(),
  );
  expect(over.problem).toBeNull();
  expect(over.pose).toMatchObject({ x: 0, y: STOREY, z: 0 });
  const top = habitats.add(over).piece;
  expect(habitats.neighbours(home, shaft).map(({ id }) => id)).toEqual([1, top.id]);

  // The same place again is taken, and so is the room's own level.
  expect(habitats.openPorts().some(({ port }) => port.y === STOREY && port.z === 3)).toBe(false);
  const feet = (x: number, y: number, z: number) =>
    habitats.roomAt(home.toWorld(x, y, z))?.piece.id;
  expect(feet(0, 0.2, 0)).toBe(1);
  expect(feet(0, STOREY + 0.2, 0)).toBe(top.id);
  expect(feet(0, 3.3, 0)).toBeUndefined();
  expect(feet(0, 0.2, 4.75)).toBe(shaft.id);
  expect(feet(0, STOREY + 1.7, 4.75)).toBe(shaft.id);
  // Half way up the stairs, on them and under them.
  expect(feet(5.5, 1.2, 0)).toBe(stairs.id);
  expect(feet(5.5, 3.2, 0)).toBe(stairs.id);
  expect(feet(5.5, 0.5, 0)).toBeUndefined();
  expect(feet(3.1, 3.2, 0)).toBeUndefined();

  const saved = homeSchema.array().parse(JSON.parse(JSON.stringify(habitats.capture())));
  const again = new Habitats(
    modules,
    () => 10,
    () => 0,
  );
  again.restore(saved);
  expect(again.capture()).toEqual(saved);
});

it('keeps a whole storey clear of the roof below, and doors clear of both', () => {
  const { habitats, home } = begin();
  habitats.add(at(habitats, home, 'hab_stairs', [3, 0, 0]));
  habitats.add(at(habitats, home, 'hab_junction', [8, STAIRS, 0]));
  // Two metres up is not enough to pass over the first room.
  const back = at(habitats, home, 'hab_room', [9.5, STAIRS, -1.5]);
  expect(back.problem).toBeNull();
  const high = at(habitats, home, 'hab_airlock', [9.5, STAIRS, -1.5]);
  expect(high.piece.y).toBe(STAIRS);
  expect(high.problem).toBeNull();
  // A long ramp comes down from the second storey. The fourth is out of reach of any.
  const tower = begin();
  tower.habitats.add(at(tower.habitats, tower.home, 'hab_shaft', [3, 0, 0]));
  const door = (storey: number) =>
    at(tower.habitats, tower.home, 'hab_airlock', [6.5, storey * STOREY, 0]).problem;
  expect(door(1)).toBeNull();
  for (const storey of [1, 2])
    tower.habitats.add(at(tower.habitats, tower.home, 'hab_shaft', [3, storey * STOREY, 0]));
  expect(door(3)).toMatch(/ramp/);
});

it('never lets a way out be taken from a floor above it', () => {
  const { habitats, home } = begin();
  const lock = habitats.add(at(habitats, home, 'hab_airlock', [-3, 0, 0])).piece;
  const shaft = habitats.add(at(habitats, home, 'hab_shaft', [3, 0, 0])).piece;
  const above = home.toWorld(4.75, STOREY + 0.02, 0);
  expect(habitats.hold(home, shaft, above)).toBe('You are standing in it.');
  expect(habitats.hold(home, lock, above)).toBe('That is your way out.');
  expect(habitats.hold(home, shaft, home.toWorld(0, 0.02, 0))).toBeNull();
});

it('stands on the ground, on the roof below, or on nothing over glass', () => {
  const { habitats, home } = begin();
  const ground = land();
  habitats.add(at(habitats, home, 'hab_shaft', [0, 0, 3]));
  const over = habitats.add(
    habitats.propose(
      habitats.module('hab_room'),
      aim(home.toWorld(0, STOREY + 1.6, 7.5), home.toWorld(0, STOREY + 1.25, 3)),
      ground,
    ),
  ).piece;
  const [first] = home.pieces;
  if (!first) throw new Error('No room');
  const down = legsOf(habitats, home, first, ground);
  expect(down).toHaveLength(4);
  expect(down.every((leg) => leg && !leg.onRoof && leg.base < leg.top)).toBe(true);
  const up = legsOf(habitats, home, over, ground);
  expect(up.every((leg) => leg?.onRoof && leg.top - leg.base > 0.9)).toBe(true);
  // The same room over a glass one.
  home.pieces = home.pieces.map((piece) =>
    piece === first ? { ...piece, module: 'hab_dome' } : piece,
  );
  expect(legsOf(habitats, home, over, ground)).toEqual([null, null, null, null]);
  // A stairway is no roof over its own feet.
  const stairs = habitats.add(at(habitats, home, 'hab_stairs', [3, 0, 0], ground)).piece;
  const steps = legsOf(habitats, home, stairs, ground);
  expect(steps.every((leg) => leg && !leg.onRoof)).toBe(true);
  expect(Math.max(...steps.map((leg) => leg?.top ?? 0))).toBeGreaterThan(1);
});

it('stands an upper floor over a gathering site, but never a lower one', () => {
  const [ox, , oz] = begin().home.origin;
  // Past the shaft that stands on the +X side of the first room.
  const place = { at: [ox + 9, oz] as const, radius: 0.7, reason: 'In the way.' };
  for (const under of [true, false]) {
    const { habitats, home } = begin(land(), [{ ...place, ...(under && { under }) }]);
    habitats.add(at(habitats, home, 'hab_shaft', [3, 0, 0]));
    const low = at(habitats, home, 'hab_corridor', [6.5, 0, 0]);
    expect(low.piece.y).toBe(0);
    expect(low.problem).toBe('In the way.');
    const high = at(habitats, home, 'hab_corridor', [6.5, STOREY, 0]);
    expect(high.piece.y).toBe(STOREY);
    expect(high.problem).toBe(under ? null : 'In the way.');
  }
});
