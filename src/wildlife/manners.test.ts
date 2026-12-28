import { describe, expect, it } from 'vitest';
import { Structure, upright, Walls } from '../core/walls';
import type { Call, Vec3 } from '../contracts';
import { Bell } from './bell';
import { DrownedLamp, Strider, type CityAir } from './city-life';
import { Familiars } from './familiar';
import { Lofter, Vesper } from './far-life';
import { flat, type Ground, type Land } from './land';
import { Manners } from './manners';
import { nobody, type Whistled } from './neighbours';
import { Round, swims, type Point } from './round';
import { apart, type Visitor } from './sea';
import { Stilt } from './stilt';

const STEP = 1 / 30;
const air: CityAir = { wind: () => null, columns: [], stones: [], cups: [] };

const somebody = (at: Vec3): Visitor & { position: Point } => ({
  ...{ position: [...at] as Point, velocity: [0, 0, 0] as Point, speed: 0 },
  ...{ near: true, under: false, craft: false, noise: 0, cover: 0, quiet: 1 },
});

/** A plain by the water, with somebody on it who can whistle, and perhaps a house. */
function plain(at: Vec3, level = 1) {
  const whistles: Whistled[] = [];
  const around = { ...nobody, whistles };
  const walls = new Walls();
  const visitor = somebody(at);
  const land = {
    ...{ visitor, around, lamps: [], dark: 0, wet: 0, mist: 0, morning: 0, gale: 0, omen: 0 },
    ...{ wind: [0, 0, 0] as Point, time: 0, pulse: 0, still: false, overhead: [] },
    ...{ floor: () => level, clear: () => true, stir: () => undefined },
    sea: { walls, around, visitor },
  } satisfies Land;
  /** `call` is let out in the first frame of these seconds. */
  const run = (seconds: number, each: (dt: number) => unknown, call?: Call) => {
    if (call) whistles.push({ call, position: [...visitor.position] });
    for (let t = 0; t < seconds; t += STEP) {
      land.time += STEP;
      each(STEP);
      whistles.length = 0;
    }
  };
  return { land, run, visitor, walls };
}

/** One room, `half` metres to each side of its middle. */
const room = (at: Vec3, half: Vec3): Structure => new Structure([{ at, half, axes: upright(0) }]);

const plot = (at: Vec3, radius: number, count = 1): Ground => ({ at, radius, count });

describe('manners', () => {
  it('treat a stranger who says nothing as ever', () => {
    const one = new Manners(0.3, 40);
    expect(one.berth).toBe(1);
    one.hear([], STEP, [0, 0, 0]);
    expect(one.berth).toBe(1);
    expect(one.answer).toBe(0);
  });

  it('let somebody nearer who is known, or who asks', () => {
    const { run, visitor } = plain([10, 1, 0]);
    const one = new Manners(0.3, 40);
    one.familiar.known = 1;
    expect(one.berth).toBeCloseTo(0.4);
    one.familiar.known = 0;
    const calls: Whistled[] = [{ call: 'falling', position: visitor.position }];
    const each = (dt: number) => {
      one.hear(calls, dt, [0, 1, 0]);
      calls.length = 0;
    };
    run(1, each);
    expect(one.berth).toBeLessThan(0.7);
    run(16, each);
    expect(one.berth).toBe(1);
  });
});

it('learns to know somebody on land as well', () => {
  const all = new Familiars();
  const swimmer: Visitor = { ...somebody([0, 1, 0]), near: false };
  const one = all.of('wades', [0, 0, 0]);
  const spend = () => {
    for (let t = 0; t < 600; t++) {
      one.meets(4);
      all.learn(swimmer, 1);
    }
    return one.learned;
  };
  expect(spend()).toBe(0);
  all.ashore = { ...somebody([0, 1, 0]) };
  expect(spend()).toBeGreaterThan(0.05);
});

describe('those that walk the courts', () => {
  const start = (at: Vec3) => {
    const here = plain(at);
    const one = new Strider(plot([0, 1, 0], 12), 3);
    one.settle(here.land);
    const each = (dt: number) => {
      one.update(here.land, dt, air, 0);
    };
    return { ...here, one, each };
  };

  it('come a few steps when they are called, and stop short', () => {
    const { run, one, each, visitor } = start([20, 1, 0]);
    run(2, each);
    const before = flat(one.walker.position, visitor.position);
    run(9, each, 'short-long');
    const after = flat(one.walker.position, visitor.position);
    expect(after).toBeLessThan(before - 3);
    expect(after).toBeGreaterThan(2);
  });

  it('run from an alarm that they would not have minded otherwise', () => {
    const { run, one, each } = start([20, 1, 0]);
    run(2, each);
    expect(one.mood).not.toBe('fleeing');
    run(0.8, each, 'thrice');
    expect(one.mood).toBe('fleeing');
  });
});

describe('the one that wades', () => {
  const round = new Round(
    Array.from({ length: 24 }, (_, i): Vec3 => {
      const a = (i / 24) * Math.PI * 2;
      return [Math.sin(a) * 60, 1, Math.cos(a) * 60];
    }),
  );
  const start = () => {
    const here = plain([500, 1, 0]);
    here.land.dark = 1;
    const one = new Stilt(round, 0);
    const each = (dt: number) => {
      one.update(here.land, dt);
    };
    here.run(40, each);
    return { ...here, one, each };
  };

  it('calls back, and lights up for it', () => {
    const { run, one, each, visitor } = start();
    expect(one.mood).not.toBe('asleep');
    const [x, y, z] = one.position;
    visitor.position = [x + 30, y, z];
    let called = 0;
    const watch = (dt: number) => {
      each(dt);
      if (one.call) called++;
    };
    run(3, watch, 'rising');
    expect(called).toBe(1);
    expect(one.manners.answer).toBeGreaterThan(0);
  });

  it('walks back along its round to whoever says to come', () => {
    const { run, one, each, visitor } = start();
    // Behind it, where it would not have gone.
    const [x, y, z] = one.position;
    const [ahead, , side] = one.nose;
    visitor.position = [x - 24 * ahead, y, z - 24 * side];
    const before = flat(one.position, visitor.position);
    run(9, each, 'short-long');
    expect(flat(one.position, visitor.position)).toBeLessThan(before - 2);
  });
});

it('blows its bag up for a whistle, and hangs over whoever calls it', () => {
  const { run, land, visitor } = plain([16, 2.6, 0]);
  const one = new Lofter(plot([0, 1, 0], 10), 1);
  const each = (dt: number) => {
    one.update(land, dt, visitor.position);
  };
  run(20, each);
  const before = flat(one.position, visitor.position);
  run(16, each, 'short-long');
  const after = flat(one.position, visitor.position);
  expect(after).toBeLessThan(Math.max(7.5, before - 4));
});

it('sends those that dance in the evening back to their trees', () => {
  const { run, land, visitor } = plain([6, 2.6, 0]);
  // Two in nine are curious, and the first is one of them.
  const one = new Vesper(plot([0, 1, 0], 10), 0);
  const each = (dt: number) => {
    one.update(land, dt, visitor.position, 1, true);
  };
  run(4, each);
  expect(one.visiting).toBe(true);
  run(2, each, 'thrice');
  expect(one.visiting).toBe(false);
  run(14, each);
  expect(one.visiting).toBe(true);
});

it('rings like a glass when somebody whistles right beside it', () => {
  for (const [off, rings] of [
    [6, true],
    [40, false],
  ] as const) {
    const { run, land } = plain([off, 1, 0]);
    const one = new Bell(plot([0, 1, 0], 3), 0.4);
    let rang = false;
    land.mist = 1;
    run(20, (dt) => {
      one.update(land, dt);
    });
    const each = (dt: number) => {
      one.update(land, dt);
      rang ||= one.chime;
    };
    run(0.5, each, 'rising');
    expect(rang).toBe(rings);
  }
});

describe('the ring that turns under water', () => {
  const ground = plot([0, -20, 0], 12, 6);
  const start = (at: Vec3) => {
    const here = plain(at, -26);
    const ring = DrownedLamp.ring(ground, true);
    const each = Array.from({ length: 6 }, (_, i) => new DrownedLamp(ground, i, true, ring));
    const fits = swims({ floor: () => -26 }, 2, -1.2, 1.2);
    const step = (dt: number) => {
      ring.heed(here.walls, fits, dt);
      for (const one of each) one.update(here.land, dt);
    };
    return { ...here, each, step };
  };

  it('keeps out of a home that is built in its way', () => {
    const { run, walls, each, step } = start([300, -20, 0]);
    const built = room([0, -20, 7.44], [2.5, 3, 2.5]);
    walls.update([built]);
    run(8, step);
    let least = Infinity;
    run(60, (dt) => {
      step(dt);
      for (const { position } of each) least = Math.min(least, walls.gap(position));
    });
    expect(least).toBeGreaterThan(0.6);
  });

  it('makes way for somebody who swims in, and brightens for a whistle', () => {
    const { run, each, step, visitor } = start([0, -20, 7.44]);
    // One of them is right there when they come.
    run(5, step);
    let least = Infinity;
    run(40, (dt) => {
      step(dt);
      for (const { position } of each) least = Math.min(least, apart(position, visitor.position));
    });
    expect(least).toBeGreaterThan(0.7);
    const dim = each.map((one) => one.bright);
    const full = dim.map(() => 0);
    // The answer goes round from one to the next, so they do not all shine at once.
    const watch = (dt: number) => {
      step(dt);
      each.forEach((one, i) => (full[i] = Math.max(full[i] ?? 0, one.bright)));
    };
    run(3, watch, 'twice');
    full.forEach((most, i) => {
      expect(most).toBeGreaterThan((dim[i] ?? 0) + 0.3);
    });
  });
});

it('floats round a house and not through it', () => {
  const { run, land, walls, visitor } = plain([300, 1, 0]);
  walls.update([room([4, 4, 0], [4, 4, 4])]);
  const one = new Lofter(plot([0, 1, 0], 16), 2);
  one.position[0] = -14;
  let least = Infinity;
  run(120, (dt) => {
    one.update(land, dt, visitor.position);
    if (land.time > 6) least = Math.min(least, walls.gap(one.position));
  });
  expect(least).toBeGreaterThan(0.8);
});

it('knows how high a house stands that is flown over', () => {
  const walls = new Walls();
  walls.update([room([0, 4, 0], [3, 4, 3])]);
  expect(walls.over(5, 0, 5)).toBeCloseTo(8);
  expect(walls.over(60, 0, 5)).toBe(-Infinity);
});
