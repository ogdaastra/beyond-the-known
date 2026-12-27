import { describe, expect, it } from 'vitest';
import { Walls } from '../core/walls';
import type { Vec3 } from '../contracts';
import { SPLAY } from './giant-bodies';
import { Hoopback, PACE } from './hoopback';
import { Flock } from './kite';
import type { Ground, Land } from './land';
import { nobody, type Presence } from './neighbours';
import { Pack } from './pack';
import { Pasture } from './pasture';
import { Remains, stage } from './remains';
import { Round, type Point } from './round';
import { apart } from './sea';
import { Shoal } from './shoal';
import { Stoop } from './stoop';
import { cropped, trail, type Trace } from './traces';
import { passable, SPELL, Trip, type Stop } from './trips';
import { Turncoat } from './turncoat';
import { Warden } from './warden';

const STEP = 1 / 30;
const BED = -16;
const DAY = 28 * 60;

/** Open water over a level bed, with somebody a long way off. */
const water = (bed = BED) => ({
  visitor: {
    ...{ position: [500, -8, 0] as Point, velocity: [0, 0, 0] as Point, speed: 0 },
    ...{ near: true, under: true, craft: false, noise: 0, cover: 0, quiet: 1 },
  },
  around: { ...nobody, hunters: [] as Presence[] },
  ...{ lamps: [], dark: 0, night: 0, time: 0, still: false, walls: new Walls() },
  floor: () => bed,
  stir: () => undefined,
  halo: () => undefined,
});
type Water = ReturnType<typeof water>;

function run(sea: Water, seconds: number, each: (t: number) => void): void {
  for (let t = 0; t < seconds; t += STEP) {
    sea.time += STEP;
    each(t);
  }
}
const seen = ({ here }: Shoal) => here.reduce((sum, one) => sum + one, 0);

describe('the rounds of a shoal', () => {
  const home: Vec3 = [0, -8, 0];
  const at: Vec3 = [40, -10, 10];
  const herd: Stop = { kind: 'herd', range: 2, when: 'day', at: () => at };

  it('go by the hour alone, out and home again, no faster than they can swim', () => {
    const [trip, again] = [new Trip(home, [herd], 3), new Trip(home, [herd], 3)];
    const here: Point = [0, 0, 0];
    const there: Point = [0, 0, 0];
    const last: Point = [0, 0, 0];
    let visits = 0;
    let idle = 0;
    for (let hour = 0; hour < SPELL * 16; hour += 1) {
      const leg = trip.where(hour, false, here);
      if (hour) expect(apart(here, last)).toBeLessThan(2.2);
      for (const k of [0, 1, 2] as const) last[k] = here[k];
      if (leg.stop && leg.there) {
        visits++;
        expect(apart(here, at)).toBeLessThan(0.01);
      }
      if (!leg.stop) idle++;
    }
    expect(visits).toBeGreaterThan(200);
    expect(idle).toBeGreaterThan(200);
    // Somebody who turns up late finds them where they would have been.
    trip.where(1234, false, here);
    again.where(1234, false, there);
    expect(there).toEqual(here);
  });

  it('leave out what is closed, gone or for another time of day', () => {
    const spot: Point = [0, 0, 0];
    const goes = (trip: Trip, dark: boolean) => {
      for (let hour = 0; hour < SPELL * 20; hour += 10)
        if (trip.where(hour, dark, spot).stop) return true;
      return false;
    };
    expect(goes(new Trip(home, [herd], 3), false)).toBe(true);
    expect(goes(new Trip(home, [herd], 3), true)).toBe(false);
    expect(goes(new Trip(home, [{ ...herd, at: () => null }], 3), false)).toBe(false);
    expect(goes(new Trip(home, [herd], 3, () => false), false)).toBe(false);
  });

  it('never lead over land', () => {
    expect(passable(() => -12, home, at)).toBe(true);
    expect(passable((x) => (x > 15 && x < 25 ? -1 : -12), home, at)).toBe(false);
    expect(passable((x) => (x > 30 ? null : -12), home, at)).toBeNull();
  });
});

describe('a shoal that is eaten from', () => {
  it('loses the nearest, keeps most, and is whole again some minutes later', () => {
    const [sea, shoal] = [water(), new Shoal([0, -8, 0], 3, 40, 1)];
    shoal.update(sea, STEP, []);
    expect(shoal.lose([60, -8, 0], 3)).toBe(false);
    let eaten = 0;
    for (let i = 0; i < 40; i++) if (shoal.lose(shoal.middle, 9)) eaten++;
    expect(eaten).toBe(12);
    expect(seen(shoal)).toBe(28);
    for (let t = 0; t < 230; t += 0.25) shoal.update(sea, 0.25, []);
    expect(seen(shoal)).toBe(40);
  });
});

describe('those that hunt together', () => {
  const hunts = (seconds: number, barred: (t: number) => boolean) => {
    const sea = water();
    const shoal = new Shoal([12, BED + 8, 0], 4, 40, 2);
    const pack = new Pack({ at: [0, BED + 7, 0], radius: 10, count: 4 }, 0);
    let [calls, catches] = [0, 0];
    run(sea, seconds, (t) => {
      pack.barred = barred(t);
      shoal.update(sea, STEP, []);
      pack.update(sea, STEP, [shoal]);
      if (pack.act === 'call') calls++;
      if (pack.act === 'catch') catches++;
    });
    return { calls, catches };
  };

  it('hunt again when they are hungry again', () => {
    const { calls, catches } = hunts(260, () => false);
    expect(calls).toBeGreaterThan(1);
    expect(catches).toBeGreaterThan(calls * 3);
  });

  it('get nothing while their shoal is in among others', () => {
    expect(hunts(75, () => true)).toMatchObject({ catches: 0 });
  });

  it('are in the middle of whatever the hour says, for somebody who has just come', () => {
    const sea = water();
    const shoal = new Shoal([12, BED + 8, 0], 4, 40, 2);
    const pack = new Pack({ at: [0, BED + 7, 0], radius: 10, count: 4 }, 0);
    const moods = new Set<string>();
    let scraps = 0;
    for (let hour = 0; hour < 175; hour += 5) {
      if (pack.settle(sea, hour, [shoal])) scraps++;
      moods.add(pack.mood);
    }
    expect([...moods].sort()).toEqual(['driving', 'resting']);
    expect(scraps).toBeGreaterThan(0);
  });
});

describe('an animal that keeps its ground', () => {
  it('drives out others that settle there, a while after they came, and goes home', () => {
    const [sea, one] = [water(-10), new Warden([0, -9, 0], 1)];
    const ousts: number[] = [];
    let far = 0;
    run(sea, 24, (t) => {
      if (t > 4 && t < 14) one.trespass = [2.5, -8, 1];
      one.update(sea, STEP);
      if (one.ousts) ousts.push(t);
      far = Math.max(far, apart(one.rover.position, one.home));
    });
    expect(ousts).toHaveLength(1);
    expect(ousts[0]).toBeGreaterThan(7);
    expect(far).toBeGreaterThan(0.8);
    expect(apart(one.rover.position, one.home)).toBeLessThan(1.5);
  });

  it('has no time for them while somebody larger is about', () => {
    const [sea, one] = [water(-10), new Warden([0, -9, 0], 1)];
    let ousts = 0;
    sea.visitor.position = [7, -8, 0];
    run(sea, 10, () => {
      one.trespass = [2.5, -8, 1];
      one.update(sea, STEP);
      if (one.ousts) ousts++;
    });
    expect(ousts).toBe(0);
  });
});

it('falls on what it eats, goes through it, and climbs back to its own place', () => {
  const sea = water(-190);
  const one = new Stoop({ at: [20, -150, 0], radius: 14, count: 1 }, 0);
  const update = () => {
    one.update(sea, STEP, sea.visitor.position);
  };
  run(sea, 3, update);
  expect(one.idle).toBe(true);
  const fish: Vec3 = [20, -178, 26];
  one.fall(() => fish);
  let least = Infinity;
  run(sea, 14, () => {
    update();
    least = Math.min(least, apart(one.rover.position, fish));
  });
  expect(least).toBeLessThan(4);
  expect(one.quarry).toBeNull();
  // It is not cross with anybody.
  expect(one.temper.mood).toBe('calm');
  run(sea, 25, update);
  expect(apart(one.rover.position, one.home)).toBeLessThan(30);
});

it('turns out its light for a hunter, and is somewhere else', () => {
  const [sea, one] = [water(-40), new Turncoat([0, -20, 0], 10, 1)];
  const step = () => {
    one.update(sea, STEP);
  };
  run(sea, 3, step);
  const before: Point = [...one.rover.position];
  let bursts = 0;
  run(sea, 6, (t) => {
    if (t < 3) one.foe = [before[0], before[1] + 4, before[2] + 3];
    step();
    if (one.bursts) bursts++;
  });
  expect(bursts).toBe(1);
  expect(apart(one.rover.position, before)).toBeGreaterThan(3);
});

it('goes into the water after a fish once, and comes out flying', () => {
  const air = {
    ...{ visitor: water().visitor, around: nobody, lamps: [], dark: 0, gale: 0, omen: 0, time: 0 },
    ...{
      wind: [0, 0, 0],
      still: false,
      walls: new Walls(),
      floor: () => -12,
      clear: () => true,
      stir: () => undefined,
    },
  } as unknown as Land;
  const flock = new Flock([{ at: [0, 40, 0], radius: 14, count: 1 }], [[0, 1, 20]]);
  const live = (seconds: number, each: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      flock.update(air, STEP, []);
      each();
    }
  };
  live(10, () => undefined);
  const [one] = flock.each;
  if (!one) throw new Error('Nobody is flying');
  const fish: Vec3 = [30, -3, 10];
  one.plunge(() => fish);
  const breaks: string[] = [];
  let [grabs, least, deepest] = [0, Infinity, 0];
  live(20, () => {
    if (one.breaks) breaks.push(one.breaks);
    if (one.grabs) {
      grabs++;
      least = apart(one.position, fish);
    }
    deepest = Math.min(deepest, one.position[1]);
  });
  expect(breaks).toEqual(['in', 'out']);
  expect(grabs).toBe(1);
  expect(least).toBeLessThan(4);
  expect(deepest).toBeGreaterThan(-6);
  expect(one.mood).toBe('soaring');
  expect(one.position[1]).toBeGreaterThan(1);
});

describe('what is left on the bed', () => {
  const herds: Ground = { at: [0, BED + 0.8, 0], radius: 16, count: 5 };

  it('is a whole animal, then bones, then nothing, whether or not anybody comes', () => {
    const order: string[] = [];
    let sunk = 0;
    for (let hour = 0; hour < DAY * 12; hour += DAY / 20) {
      const now = stage(hour, 0.4);
      if (now.stage !== order.at(-1)) order.push(now.stage);
      else expect(now.sunk).toBeGreaterThanOrEqual(sunk);
      sunk = now.sunk;
    }
    const cycle = ['whole', 'bones', 'none'];
    const first = cycle.indexOf(order[0] ?? '');
    order.forEach((one, i) => {
      expect(one).toBe(cycle[(first + i) % 3]);
    });
    expect(order.length).toBeGreaterThan(5);
  });

  it('lies on level ground outside the meadow, and not on a wall', () => {
    const one = new Remains(herds, 0.4);
    one.settle(water(), 0);
    expect(Math.hypot(one.at?.[0] ?? 0, one.at?.[2] ?? 0)).toBeGreaterThan(herds.radius);
    const steep = new Remains(herds, 0.4);
    steep.settle({ ...water(), floor: (x: number) => BED + x }, 0);
    expect(steep.at).toBeNull();
    expect(steep.feast).toBeNull();
  });

  it('shows where a walker has been and not where it is going', () => {
    const round = new Round(
      Array.from({ length: 24 }, (_, i): Vec3 => {
        const a = (i / 24) * Math.PI * 2;
        return [240 * Math.sin(a), -36, 240 * Math.cos(a)];
      }),
    );
    const walker = new Hoopback(round, 0);
    const [hour, now, prints]: [number, Point, Trace[]] = [200, [0, 0, 0], []];
    round.sample(hour * PACE, now);
    trail([walker], hour, now, prints);
    expect(prints.length).toBeGreaterThan(12);
    const next: Point = [0, 0, 0];
    round.sample(hour * PACE + 2, next);
    const way = [next[0] - now[0], next[2] - now[2]] as const;
    for (const { x, z, age } of prints) {
      expect((x - now[0]) * way[0] + (z - now[2]) * way[1]).toBeLessThan(0);
      expect(age).toBeGreaterThan(0);
      expect(Math.abs(Math.hypot(x, z) - 240)).toBeLessThan(SPLAY + 2);
    }
    // An hour's walk away there is nothing yet.
    const none: Trace[] = [];
    round.sample(hour * PACE + 200, next);
    trail([walker], hour, next, none);
    expect(none).toHaveLength(0);
  });

  it('is bare where a herd has fed, more so where it was last', () => {
    const [herd, patches]: [Pasture, Trace[]] = [new Pasture(herds, 1), []];
    cropped([herd], 5000, [0, BED + 3, 0], patches);
    expect(patches.length).toBeGreaterThan(20);
    expect(new Set(patches.map(({ key }) => key)).size).toBe(patches.length);
    const later: Trace[] = [];
    cropped([herd], 5010, [0, BED + 3, 0], later);
    const known = new Map(later.map((one) => [one.key, one]));
    // The same ones are still there, and older.
    const kept = patches.filter(({ key }) => known.has(key));
    expect(kept.length).toBeGreaterThan(patches.length * 0.8);
    for (const { key, x, age } of kept) {
      expect(known.get(key)?.x).toBe(x);
      expect(known.get(key)?.age).toBeCloseTo(age + 10, 6);
    }
    later.length = 0;
    cropped([herd], 5000, [400, BED + 3, 0], later);
    expect(later).toHaveLength(0);
  });
});
