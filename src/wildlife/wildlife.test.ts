import { describe, expect, it } from 'vitest';
import { Walls } from '../core/walls';
import type { Vec3 } from '../contracts';
import { Bed } from './beds';
import { colossus, lancer, warden, wick } from './bodies';
import { foldfin, glint, hushling, risen } from './school-bodies';
import { Colossus, PACE } from './colossus';
import { fan } from './fan-body';
import { Flesh } from './flesh';
import { lamp } from './lamp-body';
import { rasp } from './rasp-body';
import { Lancer } from './lancer';
import { nobody } from './neighbours';
import { Round, type Point } from './round';
import { apart, lit, type Lamp, type Sea } from './sea';
import { Shoal } from './shoal';
import { Sighting } from '../core/sighting';
import { GROUND, Warden, WARNING } from './warden';
import { Wick } from './wick';

const STEP = 1 / 30;

type Water = { -readonly [K in keyof Sea]: Sea[K] };

/** Open water over a level bed, with somebody in it. */
function water(bed = -20, at: Vec3 = [0, -10, 0]): Water {
  return {
    visitor: {
      position: [...at],
      velocity: [0, 0, 0],
      speed: 0,
      near: true,
      under: true,
      craft: false,
      noise: 0,
      cover: 0,
      quiet: 1,
    },
    around: nobody,
    lamps: [],
    dark: 0,
    night: 0,
    time: 0,
    still: false,
    walls: new Walls(),
    floor: () => bed,
    stir: () => undefined,
    halo: () => undefined,
  };
}

function live(sea: Water, seconds: number, each: (dt: number, t: number) => void): void {
  for (let t = 0; t < seconds; t += STEP) {
    sea.time += STEP;
    each(STEP, t);
  }
}

const torch = (at: Vec3, metres = 34): Lamp => ({ position: at, direction: [0, 0, -1], metres });

describe('a shoal', () => {
  const settled = (sea: Water) => {
    const shoal = new Shoal([0, -8, 0], 8, 40, 1);
    live(sea, 8, (dt) => {
      shoal.update(sea, dt, []);
    });
    return shoal;
  };

  it('keeps together and keeps moving with nobody about', () => {
    const sea = water(-20, [500, -10, 0]);
    const shoal = settled(sea);
    const before = [...shoal.middle] as Point;
    live(sea, 20, (dt) => {
      shoal.update(sea, dt, []);
    });
    expect(apart(before, shoal.middle)).toBeGreaterThan(2);
    for (let i = 0; i < shoal.count; i++) {
      const at = Array.from(shoal.body.subarray(i * 6, i * 6 + 3)) as Point;
      expect(apart(at, shoal.middle)).toBeLessThan(6);
      expect(at[1]).toBeGreaterThan(-20);
      expect(at[1]).toBeLessThan(0);
    }
    expect(shoal.fear).toBeLessThan(0.05);
  });

  it('parts round whatever comes through it, then closes again', () => {
    const sea = water();
    const shoal = settled(sea);
    const position = [...shoal.middle] as Point;
    live(sea, 1.5, (dt) => {
      shoal.update(sea, dt, [{ position, reach: 3 }]);
    });
    expect(shoal.fear).toBeGreaterThan(0.3);
    for (let i = 0; i < shoal.count; i++)
      expect(
        apart(Array.from(shoal.body.subarray(i * 6, i * 6 + 3)) as Point, position),
      ).toBeGreaterThan(1);
    live(sea, 14, (dt) => {
      shoal.update(sea, dt, []);
    });
    expect(shoal.fear).toBeLessThan(0.1);
  });
});

describe('an animal that comes to lights', () => {
  const night = () => ({ ...water(-30), dark: 1, night: 1 });
  const arrive = (sea: Water) => {
    const one = new Wick(2);
    live(sea, 4, (dt) => {
      one.update(sea, dt);
    });
    expect(one.mood).not.toBe('away');
    return one;
  };

  it('stays in the deep by day', () => {
    const sea = water(-30);
    const one = new Wick(2);
    live(sea, 10, (dt) => {
      one.update(sea, dt);
    });
    expect(one.mood).toBe('away');
  });

  it('gathers at a lamp, keeps its distance, and follows it', () => {
    const sea = night();
    const one = arrive(sea);
    sea.lamps = [torch([0, -10, 0])];
    let trills = 0;
    live(sea, 25, (dt) => {
      one.update(sea, dt);
      if (one.cry === 'trill') trills++;
    });
    expect(one.mood).toBe('drawn');
    expect(trills).toBe(1);
    expect(apart(one.rover.position, [0, -10, 0])).toBeLessThan(6);
    expect(apart(one.rover.position, [0, -10, 0])).toBeGreaterThan(1);

    const moved: Point = [12, -10, 0];
    sea.lamps = [torch(moved)];
    sea.visitor.position[0] = 12;
    live(sea, 15, (dt) => {
      one.update(sea, dt);
    });
    expect(apart(one.rover.position, moved)).toBeLessThan(6);
  });

  it('flees from a motor, and leaves by itself once the light is out', () => {
    const sea = night();
    const one = arrive(sea);
    sea.lamps = [torch([0, -10, 0])];
    live(sea, 25, (dt) => {
      one.update(sea, dt);
    });
    sea.visitor.noise = 1;
    live(sea, 0.2, (dt) => {
      one.update(sea, dt);
    });
    expect(one.mood).toBe('startled');
    live(sea, 3, (dt) => {
      one.update(sea, dt);
    });
    expect(apart(one.rover.position, sea.visitor.position)).toBeGreaterThan(9);
    sea.visitor.noise = 0;
    sea.lamps = [];
    sea.dark = sea.night = 0;
    live(sea, 60, (dt) => {
      one.update(sea, dt);
    });
    expect(one.mood).toBe('away');
  });
});

describe('a hunter', () => {
  const hunt = (sea: Water, seconds: number) => {
    const one = new Lancer();
    const middle: Point = [0, -9, -14];
    let rushes = 0;
    let closest = Infinity;
    live(sea, seconds, (dt) => {
      one.update(sea, dt, { middle });
      if (one.struck) rushes++;
      if (one.mood !== 'away')
        closest = Math.min(closest, apart(one.rover.position, sea.visitor.position));
    });
    return { one, rushes, closest };
  };

  it('rushes shoals at night, whether or not anybody is watching, and never people', () => {
    const sea = { ...water(-30, [0, -9, 6]), dark: 1, night: 1 };
    const { rushes, closest } = hunt(sea, 70);
    expect(rushes).toBeGreaterThan(1);
    expect(closest).toBeGreaterThan(2);
    expect(hunt({ ...water(-30, [0, -9, 6]), dark: 0, night: 0 }, 40).one.mood).toBe('away');
  });

  it('turns away from a lamp', () => {
    const sea = { ...water(-30, [0, -9, 6]), dark: 1, night: 1 };
    const { one } = hunt(sea, 10);
    const from = one.rover.position;
    const far = apart(from, sea.visitor.position);
    const d = [0, 1, 2].map((k) => ((from[k] ?? 0) - (sea.visitor.position[k] ?? 0)) / far);
    sea.lamps = [{ position: sea.visitor.position, direction: d as unknown as Vec3, metres: 60 }];
    one.update(sea, STEP, { middle: [0, -9, -14] });
    expect(one.mood).toBe('veering');
    sea.lamps = [];
    live(sea, 3, (dt) => {
      one.update(sea, dt, { middle: [0, -9, -14] });
    });
    expect(apart(one.rover.position, sea.visitor.position)).toBeGreaterThan(far);
  });
});

describe('an animal that keeps its ground', () => {
  const at: Vec3 = [0, -20, 0];
  const meet = (range: number) => {
    const sea = water(-20, [range, -18.5, 0]);
    const one = new Warden(at, 1);
    live(sea, 0.1, (dt) => {
      one.update(sea, dt);
    });
    return { sea, one };
  };

  it('takes no notice of anybody who keeps off', () => {
    const { sea, one } = meet(12);
    live(sea, 20, (dt) => {
      one.update(sea, dt);
    });
    expect(one.mood).toBe('resting');
  });

  it('gives warning for seconds before it moves, and lets anybody leave', () => {
    const { sea, one } = meet(5);
    let knocks = 0;
    let warned = 0;
    let struck = 0;
    live(sea, 20, (dt) => {
      one.update(sea, dt);
      if (one.act === 'knock') knocks++;
      if (one.act === 'strike' || one.act === 'rush') struck++;
      if (one.mood !== 'warning') return;
      warned += dt;
      // An unhurried swim straight back out.
      if (warned > 1) sea.visitor.position[0] += 2.1 * dt;
    });
    // It stops counting as soon as they turn to go.
    expect(knocks).toBeGreaterThan(1);
    expect(struck).toBe(0);
    expect(sea.visitor.position[0]).toBeGreaterThan(GROUND);
    expect(one.crest).toBeLessThan(0.3);
  });

  it('shoves whoever stays, once, and goes home', () => {
    const { sea, one } = meet(5);
    let warnedAt = 0;
    let struckAt = 0;
    let strikes = 0;
    live(sea, 24, (dt, t) => {
      one.update(sea, dt);
      if (one.mood === 'warning' && !warnedAt) warnedAt = t;
      if (one.act !== 'strike') return;
      struckAt = t;
      strikes++;
    });
    expect(strikes).toBe(1);
    expect(struckAt - warnedAt).toBeGreaterThan(WARNING);
    expect(apart(one.rover.position, at)).toBeLessThan(2);
  });

  it('notices less of somebody slow and dark than of a motor or a lamp', () => {
    const sea = water(-20, [6, -18.5, 0]);
    const calm = Warden.range(sea, at);
    sea.visitor.noise = 1;
    const loud = Warden.range(sea, at);
    sea.visitor.noise = 0;
    sea.lamps = [{ position: [6, -20, 0], direction: [-1, 0, 0], metres: 30 }];
    expect(lit(sea.lamps, at)).toBeGreaterThan(0.5);
    const bright = Warden.range(sea, at);
    expect(loud).toBeGreaterThan(calm * 1.5);
    expect(bright).toBeGreaterThan(calm * 1.5);
  });
});

describe('a rooted bed', () => {
  const open = (sea: Water) => {
    const bed = new Bed([0, -20, 0], 6, 30, 1, () => -20);
    live(sea, 14, (dt) => {
      bed.update(sea, dt);
    });
    return bed;
  };
  const spread = (bed: Bed) =>
    bed.each.reduce((sum, { out }) => sum + out, 0) / Math.max(1, bed.each.length);

  it('opens at night and draws in where light falls on it', () => {
    const day = water(-20, [60, -10, 0]);
    const night = { ...water(-20, [60, -10, 0]), dark: 1, night: 1 };
    expect(spread(open(night))).toBeGreaterThan(spread(open(day)) + 0.4);
    const bed = open(night);
    night.lamps = [{ position: [0, -12, 0], direction: [0, -1, 0], metres: 30 }];
    let hushes = 0;
    live(night, 2, (dt) => {
      bed.update(night, dt);
      if (bed.hush) hushes++;
    });
    expect(hushes).toBe(1);
    expect(spread(bed)).toBeLessThan(0.5);
    night.lamps = [];
    live(night, 16, (dt) => {
      bed.update(night, dt);
    });
    expect(spread(bed)).toBeGreaterThan(0.85);
  });

  it('takes no seat on a wall or out of the water', () => {
    expect(new Bed([0, 0, 0], 6, 30, 1, (x) => x * 3 - 20).each).toHaveLength(0);
    expect(new Bed([0, 0, 0], 6, 30, 1, () => 2).each).toHaveLength(0);
  });
});

describe('the largest animal', () => {
  const marks: Vec3[] = [
    [0, -10, 0],
    [60, -14, 10],
    [70, -10, 80],
    [10, -6, 90],
  ];

  it('is wherever the hour says it is, so that a save needs no word of it', () => {
    const round = new Round(marks);
    const sea = water(-30, [30, -10, 20]);
    const a = new Colossus(round, 0);
    const b = new Colossus(round, 0);
    live(sea, 30, (dt, t) => {
      a.update(sea, dt, 100 + t);
    });
    a.update(sea, STEP, 200);
    b.update(sea, STEP, 200);
    expect(a.spine).toEqual(b.spine);
    b.update(sea, STEP, 200 + round.length / PACE);
    for (const [i, joint] of a.spine.entries())
      expect(apart(joint, b.spine[i] ?? [0, 0, 0])).toBeLessThan(0.1);
  });

  it('is heard long before it is near', () => {
    const sea = water(-30, [0, 2, -70]);
    const one = new Colossus(new Round(marks), 0);
    const calls: { call: string; far: number }[] = [];
    live(sea, 120, (dt, t) => {
      one.update(sea, dt, t);
      if (one.call) calls.push({ call: one.call, far: one.far });
    });
    expect(calls.length).toBeGreaterThan(1);
    for (const { call, far } of calls) expect(call).toBe(far > 34 ? 'far' : 'near');
    expect(calls[0]?.far).toBeGreaterThan(34);
  });

  it('moves the water aside, so that nobody can swim into it', () => {
    const sea = water(-30, [0, -10, 0]);
    const one = new Colossus(new Round(marks), 0);
    one.update(sea, STEP, 40);
    const middle = one.spine[4] ?? [0, 0, 0];
    const out: Point = [0, 0, 0];
    const beside: Point = [middle[0], middle[1] + 2.6, middle[2]];
    expect(one.wash(beside, out)).toBe(true);
    expect(out[1]).toBeGreaterThan(1.5);
    expect(Math.hypot(...out)).toBeLessThan(7);
    expect(one.wash([middle[0], middle[1], middle[2] + 60], out)).toBe(false);
  });
});

it('builds every body closed and finite', () => {
  // As they are up close, and as they are for all the rest.
  const schools = Object.fromEntries(
    Object.entries({ glint, foldfin, risen, hushling, fan, lamp }).flatMap(([name, make]) => [
      [name, () => make()],
      [`${name} far off`, () => make(false)],
    ]),
  );
  for (const [name, make] of Object.entries({ wick, lancer, warden, rasp, colossus, ...schools })) {
    const body = make();
    const { position, normal } = body.attributes;
    if (!position || !normal || !body.index) throw new Error(name);
    for (const value of [...position.array, ...normal.array])
      expect(Number.isFinite(value), name).toBe(true);
    expect(Math.max(...body.index.array), name).toBeLessThan(position.count);
    body.dispose();
  }
});

describe('the scanner', () => {
  const looking = (reach = 10) => new Sighting({ eye: [0, -5, 0], gaze: [0, 0, -1] }, reach);

  it('finds the animal that is being looked at and not only the nearest one', () => {
    const sighting = looking();
    sighting.consider([2.5, -5, -3], 0.3);
    sighting.consider([0.2, -5, -8], 0.3);
    // The near side of it, and not the middle.
    expect(sighting.position).toEqual([0, -5, expect.closeTo(-7.78)]);
    sighting.reset();
    expect(sighting.position[0]).toBe(Infinity);
  });

  it('takes any part of a wide body, and nothing behind or out of reach', () => {
    const sighting = looking(26);
    sighting.consider([0, -5, 6], 3);
    sighting.consider([0, -5, -29], 1);
    expect(sighting.position[0]).toBe(Infinity);
    sighting.consider([4, -5, -12], 3);
    expect(sighting.position[0]).toBeCloseTo(1);
    expect(sighting.position[2]).toBe(-12);
  });

  it('has to be close, counted to the skin of a body and not to its middle', () => {
    const sighting = new Sighting({ eye: [0, -5, 0], gaze: [0, 0, -1] });
    sighting.consider([0, -5, -11], 0.3);
    expect(sighting.position[0]).toBe(Infinity);
    sighting.consider([0, -5, -12], 2.5);
    expect(sighting.position[2]).toBeCloseTo(-9.5);
  });

  it('prefers the closer of two in line', () => {
    const sighting = looking();
    sighting.consider([0, -5, -9], 0.3);
    sighting.consider([0.1, -5, -4], 0.3);
    expect(sighting.position[2]).toBeCloseTo(-3.72);
  });
});

describe('a fin', () => {
  it('is the right way out, whichever way it stands', () => {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      for (const rise of [0, 0.4, 3]) {
        const [x, z] = [Math.cos(a), Math.sin(a)];
        const { attributes, index } = new Flesh()
          .fin({
            root: [
              [-z * 0.3, 0, x * 0.3],
              [z * 0.3, 0, -x * 0.3],
            ],
            tip: [
              [x - z * 0.1, rise, z + x * 0.1],
              [x + z * 0.1, rise, z - x * 0.1],
            ],
            thick: 0.1,
            tint: 0xffffff,
          })
          .build();
        const at = (n: number) =>
          [0, 1, 2].map((k) => attributes.position?.getComponent(n, k) ?? 0);
        // Six times the volume, which is negative for a shape that is inside out.
        let volume = 0;
        for (let t = 0; t < (index?.count ?? 0); t += 3) {
          const [p = [], q = [], r = []] = [0, 1, 2].map((k) => at(index?.getX(t + k) ?? 0));
          const [px = 0, py = 0, pz = 0] = p;
          const [qx = 0, qy = 0, qz = 0] = q;
          const [rx = 0, ry = 0, rz = 0] = r;
          volume += px * (qy * rz - qz * ry) + py * (qz * rx - qx * rz) + pz * (qx * ry - qy * rx);
        }
        expect(volume, `${a} ${rise}`).toBeGreaterThan(0);
      }
    }
  });
});
