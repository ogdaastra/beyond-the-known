import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../contracts';
import { Bell } from './bell';
import { shedCase } from './case';
import { Swarm } from './gleam';
import { Flock, type Kite } from './kite';
import { flat, Walker, type Ground, type Land } from './land';
import { looks } from './land-bodies';
import { nobody } from './neighbours';
import { rainbacks } from './rainback';
import { Ringer } from './ringer';
import { Round, type Point } from './round';
import { Colony, POLITE, type Skirl } from './skirl';
import { CROWDED, Stilt } from './stilt';

const STEP = 1 / 30;

type Weather = { -readonly [K in keyof Land]: Land[K] };

/** Level ground a metre above the sea, on a dry calm day, with nobody on it. */
function country(floor: Land['floor'] = () => 1): Weather {
  return {
    visitor: {
      position: [500, 2.6, 0],
      velocity: [0, 0, 0],
      speed: 0,
      near: true,
      under: false,
      craft: false,
      noise: 0,
      cover: 0,
      quiet: 1,
    },
    around: nobody,
    lamps: [],
    dark: 0,
    wet: 0,
    mist: 0,
    morning: 0,
    gale: 0,
    omen: 0,
    wind: [0.3, 0, 0.2],
    time: 0,
    pulse: 0,
    still: false,
    overhead: [],
    floor,
    clear: () => true,
    stir: () => undefined,
  };
}

function live(land: Weather, seconds: number, each: (dt: number, t: number) => void): void {
  for (let t = 0; t < seconds; t += STEP) {
    land.time += STEP;
    each(STEP, t);
  }
}

/** Put somebody there, going at `speed`. */
function come(land: Weather, [x, , z]: Vec3, speed = 0): void {
  land.visitor.position[0] = x;
  land.visitor.position[2] = z;
  land.visitor.speed = speed;
}

describe('an animal on foot', () => {
  it('goes round what is in its way and never stands in it', () => {
    const land = country();
    land.clear = (x, z) => Math.hypot(x, z - 3) > 1;
    const one = new Walker();
    one.place([0, 1, 0], 0);
    live(land, 14, (dt) => {
      one.walk(land, dt, [0, 1, 6], 1.5);
      expect(land.clear(one.position[0], one.position[2])).toBe(true);
    });
    expect(flat(one.position, [0, 1, 6])).toBeLessThan(0.3);
  });

  it('stops short of the sea and of a cliff', () => {
    for (const floor of [
      (_: number, z: number) => 1 - Math.max(0, z - 2) * 0.4,
      (_: number, z: number) => (z > 3 ? 6 : 1),
    ]) {
      const land = country(floor);
      const one = new Walker();
      one.place([0, 1, 0], 0);
      live(land, 10, (dt) => one.walk(land, dt, [0, 1, 9], 1.5));
      const here = floor(one.position[0], one.position[2]);
      expect(here).toBeGreaterThan(0.3);
      expect(here).toBeLessThan(2);
    }
  });

  it('lies along the slope that it stands on', () => {
    const land = country((_, z) => 2 + z * 0.5);
    const one = new Walker();
    one.place([0, 2, 0], 0);
    one.lie(land, 0.1);
    expect(one.nose[1] / one.nose[2]).toBeCloseTo(0.5, 3);
    expect(one.roll).toBeCloseTo(0, 5);
  });
});

describe('a colony', () => {
  const home: Ground = { at: [0, 1, 0], radius: 7, count: 8 };
  const awake = ({ mood }: Skirl) => mood !== 'below' && mood !== 'peeking';
  const settled = (land: Weather) => {
    const colony = new Colony(home, 0.4, land);
    live(land, 25, (dt) => {
      colony.update(land, dt);
    });
    return colony;
  };

  it('feeds above ground by day, close to home', () => {
    const colony = settled(country());
    expect(colony.mouths.length).toBeGreaterThan(1);
    expect(colony.each.filter(awake).length).toBeGreaterThan(5);
    for (const { walker } of colony.each)
      expect(flat(walker.position, home.at)).toBeLessThan(home.radius + 1);
  });

  it('runs for home together when somebody rushes it, and gives one alarm', () => {
    const land = country();
    const colony = settled(land);
    let alarms = 0;
    live(land, 5, (dt, t) => {
      come(land, [0, 0, 14 - Math.min(14, t * 5)], t < 2.8 ? 5 : 0);
      colony.update(land, dt);
      if (colony.cry === 'alarm') alarms++;
    });
    expect(alarms).toBe(1);
    expect(colony.each.filter(awake)).toHaveLength(0);
    expect(colony.each.every(({ out }) => out < 0.1)).toBe(true);
  });

  it('is out of sight when a storm is loaded, whatever it was doing before', () => {
    const land = country();
    const colony = settled(land);
    colony.reset();
    land.wet = 1;
    live(land, 3, (dt) => {
      colony.update(land, dt);
      expect(colony.each.every(({ mood, out }) => mood === 'below' && out === 0)).toBe(true);
    });
  });

  it('sends one of them to look at somebody who sits still', () => {
    const land = country();
    const colony = settled(land);
    come(land, [0, 0, home.radius + 4]);
    let asked = 0;
    let nearest = Infinity;
    live(land, 60, (dt) => {
      colony.update(land, dt);
      if (colony.cry === 'ask') asked++;
      expect(colony.each.filter(({ mood }) => mood === 'asking').length).toBeLessThan(2);
      for (const { walker } of colony.each)
        nearest = Math.min(nearest, flat(walker.position, land.visitor.position));
    });
    expect(asked).toBe(1);
    expect(nearest).toBeLessThan(POLITE + 0.6);
    expect(nearest).toBeGreaterThan(1);

    land.visitor.speed = 3;
    live(land, 1, (dt) => {
      colony.update(land, dt);
    });
    expect(colony.each.some(({ mood }) => mood === 'asking')).toBe(false);
  });

  it('lies flat under a shadow and goes on afterwards', () => {
    const land = country();
    const colony = settled(land);
    land.overhead = [[0, 6, 0]];
    live(land, 0.5, (dt) => {
      colony.update(land, dt);
    });
    const still = colony.each.filter(({ mood }) => mood === 'flat');
    expect(still.length).toBeGreaterThan(4);
    land.overhead = [];
    live(land, 12, (dt) => {
      colony.update(land, dt);
    });
    expect(colony.each.some(({ mood }) => mood === 'flat')).toBe(false);
  });

  it('is below ground at night and in rain', () => {
    for (const bad of [{ dark: 1 }, { wet: 0.8 }]) {
      const land = country();
      const colony = settled(land);
      Object.assign(land, bad);
      live(land, 25, (dt) => {
        colony.update(land, dt);
      });
      expect(colony.each.every(({ out }) => out < 0.05)).toBe(true);
    }
  });
});

describe('a colony in the weather', () => {
  const home: Ground = { at: [0, 1, 0], radius: 7, count: 8 };
  const way: Vec3[] = [home.at, [20, 1, 0], [30, 1, 8]];
  const run = (land: Weather, colony: Colony, seconds: number) => {
    live(land, seconds, (dt) => {
      colony.update(land, dt);
    });
  };

  it('goes on feeding in ordinary rain', () => {
    const land = country();
    const colony = new Colony(home, 0.4, land);
    run(land, colony, 25);
    Object.assign(land, { wet: 0.6, gale: 0.6 });
    run(land, colony, 25);
    expect(colony.each.filter(({ out }) => out > 0.9).length).toBeGreaterThan(4);
  });

  it('has some of them at the shelter when somebody comes by in the middle of a storm', () => {
    const land = country();
    const colony = new Colony(home, 0.4, land, way);
    Object.assign(land, { omen: 1, gale: 1, wet: 1 });
    run(land, colony, 1);
    const dry = colony.each.filter(({ mood }) => mood === 'huddled');
    expect(dry.length).toBeGreaterThan(2);
    // Somebody comes in out of the rain as well, and nobody runs back out into it for that.
    come(land, [30, 0, 10], 1);
    run(land, colony, 10);
    for (const { walker } of dry) expect(flat(walker.position, [30, 1, 8])).toBeLessThan(1.5);
    // The storm ends while nobody looks.
    Object.assign(land, { omen: 0, gale: 0, wet: 0 });
    land.time += 300;
    run(land, colony, 20);
    expect(colony.each.some(({ away }) => away)).toBe(false);
  });

  it('stays down its burrows in a storm at night', () => {
    const land = country();
    Object.assign(land, { dark: 1 });
    const colony = new Colony(home, 0.4, land, way);
    run(land, colony, 5);
    land.omen = 1;
    run(land, colony, 20);
    expect(colony.each.every(({ mood }) => mood === 'below')).toBe(true);
  });
});

describe('an animal that walks the shore', () => {
  // Out of deep water, along a beach, and back.
  const beach = (x: number) => (x < 0 ? -5 : 0.5);
  const round = () =>
    new Round([
      [-20, 0, 0],
      [-4, 0, 12],
      [14, 0, 12],
      [26, 0, 0],
      [14, 0, -12],
      [-4, 0, -12],
    ]);
  const evening = (index = 1) => {
    const land = country(beach);
    const one = new Stilt(round(), index);
    live(land, 3, (dt) => {
      one.update(land, dt);
    });
    return { land, one };
  };

  it('sleeps on the sea bed all day', () => {
    const { land, one } = evening();
    live(land, 30, (dt) => {
      one.update(land, dt);
    });
    expect(one.mood).toBe('asleep');
    expect(one.position[1]).toBeLessThan(-4);
  });

  it('comes ashore after dark, one foot at a time, and leaves no foot behind', () => {
    const { land, one } = evening();
    land.dark = 1;
    let ashore = 0;
    let calls = 0;
    live(land, 90, (dt) => {
      const before = one.feet.map(({ at }) => [...at] as Point);
      one.update(land, dt);
      if (one.call) calls++;
      expect(one.feet.filter(({ step }) => step < 1).length).toBeLessThan(3);
      one.feet.forEach(({ at, step }, i) => {
        // A foot that stands does not slide.
        const was = before[i];
        if (was && step === 1 && !one.treads.length) expect(flat(at, was)).toBeLessThan(0.2);
        expect(flat(at, one.position)).toBeLessThan(1.9);
      });
      if (one.position[1] > 1) ashore++;
      for (const { at } of one.treads) expect(at[1]).toBe(beach(at[0]));
    });
    expect(ashore).toBeGreaterThan(100);
    expect(calls).toBeGreaterThan(0);
  });

  it('is already out when a night is loaded', () => {
    const land = country(beach);
    land.dark = 1;
    const one = new Stilt(round(), 0);
    one.update(land, STEP);
    expect(one.mood).not.toBe('asleep');
  });

  it('is home and folded up before a storm gets there', () => {
    const { land, one } = evening();
    land.dark = 1;
    live(land, 60, (dt) => {
      one.update(land, dt);
    });
    expect(one.mood).not.toBe('asleep');
    land.omen = 1;
    live(land, 45, (dt) => {
      one.update(land, dt);
    });
    expect(one.mood).toBe('asleep');
    expect(one.position[1]).toBeLessThan(-4);
    land.omen = 0;
    live(land, 30, (dt) => {
      one.update(land, dt);
    });
    expect(one.mood).not.toBe('asleep');
  });

  it('stands tall for somebody near, and hurries from somebody too close', () => {
    const { land, one } = evening();
    land.dark = 1;
    live(land, 60, (dt) => {
      one.update(land, dt);
    });
    const seen = new Set<string>();
    const beside = (gap: number) => {
      live(land, 4, (dt) => {
        come(land, [one.position[0] + gap, 0, one.position[2]], 1);
        one.update(land, dt);
        seen.add(one.mood);
      });
    };
    beside(8);
    expect(seen).toContain('wary');
    beside(CROWDED - 1);
    expect(seen).toContain('hurrying');
  });
});

describe('an animal that waits for rain', () => {
  const patch: Ground = { at: [0, 1, 0], radius: 4, count: 4 };
  const each = (land: Weather) => rainbacks(patch, 0.5, land);

  it('is shut in dry weather, and keeps still', () => {
    const land = country();
    const all = each(land);
    expect(all).toHaveLength(4);
    const before = all.map(({ walker }) => [...walker.position] as Point);
    live(land, 40, (dt) => {
      for (const one of all) one.update(land, dt);
    });
    all.forEach((one, i) => {
      expect(one.out).toBe(0);
      expect(one.walker.position).toEqual(before[i]);
    });
  });

  it('opens in rain, follows its own line, and shuts at a heavy tread', () => {
    const land = country();
    const all = each(land);
    land.wet = 0.8;
    live(land, 90, (dt) => {
      for (const one of all) one.update(land, dt);
    });
    for (const one of all) {
      expect(one.out).toBeGreaterThan(0.9);
      const off = Math.min(...one.line.map((at) => flat(at, one.walker.position)));
      expect(off).toBeLessThan(0.15);
    }
    const [first] = all;
    if (!first) throw new Error('None');
    come(land, first.walker.position, 4);
    let shut = 0;
    live(land, 1.5, (dt) => {
      first.update(land, dt);
      if (first.cry === 'shut') shut++;
    });
    expect(shut).toBe(1);
    expect(first.out).toBeLessThan(0.1);
  });

  it('has no place where the ground will not hold it', () => {
    expect(each(country(() => -2))).toHaveLength(0);
    expect(each(country((x) => 3 + x * 2))).toHaveLength(0);
  });
});

describe('a flock', () => {
  const grounds: Ground[] = [
    { at: [0, 30, 0], radius: 14, count: 3 },
    { at: [90, 30, 0], radius: 14, count: 3 },
  ];
  const roosts: Vec3[] = [
    [80, 1, 20],
    [0, 1, 20],
  ];
  const aloft = (land: Weather) => {
    const flock = new Flock(grounds, roosts);
    live(land, 10, (dt) => {
      flock.update(land, dt, []);
    });
    return flock;
  };
  const wings = (one: Kite) => one.mood === 'soaring' || one.mood === 'stooping';

  it('stays up on a calm day and never meets the ground', () => {
    const land = country();
    const flock = aloft(land);
    let lowest = Infinity;
    live(land, 120, (dt) => {
      flock.update(land, dt, []);
      for (const { position } of flock.each) lowest = Math.min(lowest, position[1]);
    });
    expect(flock.each.every(wings)).toBe(true);
    expect(lowest).toBeGreaterThan(5);
  });

  it('goes home before bad weather and at night, each to a seat of its own', () => {
    for (const bad of [{ gale: 0.9 }, { dark: 1 }]) {
      const land = country();
      const flock = aloft(land);
      Object.assign(land, bad);
      live(land, 90, (dt) => {
        flock.update(land, dt, []);
      });
      for (const one of flock.each) {
        expect(one.mood).toBe('roosting');
        expect(one.fold).toBeGreaterThan(0.9);
        for (const other of flock.each)
          if (other !== one) expect(flat(one.position, other.position)).toBeGreaterThan(1);
      }
      // Those from the far column sit on the rock beside it.
      expect(flat(flock.each[5]?.position ?? [0, 0, 0], roosts[0] ?? [0, 0, 0])).toBeLessThan(3);
      expect(flat(flock.each[0]?.position ?? [0, 0, 0], roosts[1] ?? [0, 0, 0])).toBeLessThan(3);
    }
  });

  /** The lull before a storm, and the storm, by the clock of the sky. */
  const storm = (land: Weather, flock: Flock, each: (t: number) => void = () => undefined) => {
    live(land, 48, (dt, t) => {
      land.omen = Math.min(1, t / 28);
      land.gale = t > 22 ? 0.9 : 0.36;
      flock.update(land, dt, []);
      each(t);
    });
  };

  it('screams in the lull before a storm, and has gone with the wind when it hits', () => {
    const land = country();
    land.visitor.position[0] = 0;
    const flock = aloft(land);
    const screams = new Map<Kite, number>();
    let above = 0;
    storm(land, flock, (t) => {
      for (const one of flock.each) {
        if (one.shrieks) screams.set(one, (screams.get(one) ?? 0) + 1);
        // They go wild over their own cliff first, and all of them leave later.
        if (t < 8 && one.mood === 'panicking') above++;
        expect(one.position[1]).toBeGreaterThan(5);
      }
    });
    expect(above).toBeGreaterThan(100);
    for (const one of flock.each) {
      expect(screams.get(one)).toBeGreaterThan(6);
      expect(one.mood).toBe('gone');
      // Downwind, and too far to be seen going out.
      expect(one.position[0]).toBeGreaterThan(200);
      expect(flat(one.position, land.visitor.position)).toBeGreaterThan(420);
    }
  });

  it('is put up off its roosts by a storm in the night', () => {
    const land = country();
    land.dark = 1;
    land.visitor.position[0] = 0;
    const flock = new Flock(grounds, roosts);
    flock.update(land, STEP, []);
    expect(flock.each.every(({ mood }) => mood === 'roosting')).toBe(true);
    storm(land, flock);
    expect(flock.each.every(({ mood }) => mood === 'gone')).toBe(true);
  });

  it('comes back after the storm from out of sight', () => {
    const land = country();
    land.visitor.position[0] = 0;
    const flock = aloft(land);
    storm(land, flock);
    // Somebody went to where they had been.
    land.visitor.position[0] = 400;
    Object.assign(land, { omen: 0, gale: 0 });
    flock.update(land, STEP, []);
    for (const one of flock.each)
      expect(flat(one.position, land.visitor.position)).toBeGreaterThan(420);
    live(land, 120, (dt) => {
      flock.update(land, dt, []);
    });
    expect(flock.each.every(wings)).toBe(true);
    for (const [i, one] of flock.each.entries())
      expect(flat(one.position, grounds[i < 3 ? 0 : 1]?.at ?? [0, 0, 0])).toBeLessThan(120);
  });

  it('is not there when somebody wakes in the middle of a storm', () => {
    const land = country();
    const flock = aloft(land);
    Object.assign(land, { omen: 1, gale: 1 });
    flock.reset();
    flock.update(land, STEP, []);
    expect(flock.each.every(({ mood }) => mood === 'gone')).toBe(true);
  });

  it('crosses to the next cliff, but not over the whole sea', () => {
    const land = country();
    const near = { at: [0, 40, 0] as const, radius: 14, count: 1 };
    const flock = new Flock([near, { ...near, at: [900, 40, 0] }], roosts);
    let widest = 0;
    live(land, 300, (dt) => {
      flock.update(land, dt, []);
      widest = Math.max(widest, flat(flock.each[0]?.position ?? [0, 0, 0], near.at));
    });
    expect(widest).toBeLessThan(100);
  });

  it('drops to the water now and then, and climbs out of the dive', () => {
    const land = country(() => -6);
    const flock = aloft(land);
    let dives = 0;
    let skims = 0;
    live(land, 240, (dt) => {
      flock.update(land, dt, []);
      for (const one of flock.each) {
        if (one.cry) dives++;
        if (one.skims) skims++;
        expect(one.position[1]).toBeGreaterThan(0.3);
      }
    });
    expect(dives).toBeGreaterThan(3);
    expect(skims).toBeGreaterThan(20);
  });

  it('keeps a fast boat company, a few at a time, and lets it go', () => {
    const land = country(() => -6);
    const flock = aloft(land);
    land.visitor.craft = true;
    const { position, velocity } = land.visitor;
    position[1] = 0.6;
    velocity[2] = 9;
    land.visitor.speed = 9;
    position[0] = 0;
    position[2] = -90;
    live(land, 20, (dt) => {
      position[2] += 9 * dt;
      flock.update(land, dt, []);
    });
    const beside = flock.each.filter(({ mood }) => mood === 'beside');
    expect(beside.length).toBeGreaterThan(0);
    expect(beside.length).toBeLessThan(4);
    expect(Math.min(...beside.map((one) => flat(one.position, position)))).toBeLessThan(16);
    land.visitor.speed = 0;
    flock.update(land, STEP, []);
    flock.update(land, STEP, []);
    expect(flock.each.some(({ mood }) => mood === 'beside')).toBe(false);
  });
});

describe('a swarm', () => {
  const home: Ground = { at: [0, 1, 0], radius: 4, count: 60 };
  const dusk = () => {
    const land = country();
    land.dark = 1;
    const swarm = new Swarm(home);
    live(land, 12, (dt) => {
      swarm.update(land, dt);
    });
    return { land, swarm };
  };

  it('shows its lights only in the dark, and not in rain', () => {
    const { land, swarm } = dusk();
    expect(swarm.light).toBeGreaterThan(0.9);
    land.wet = 0.8;
    live(land, 5, (dt) => {
      swarm.update(land, dt);
    });
    expect(swarm.light).toBeLessThan(0.05);
  });

  it('comes to a lit window and goes home when it is dark again', () => {
    const { land, swarm } = dusk();
    land.lamps = [{ position: [12, 2.5, 0], metres: 8, size: 2 }];
    live(land, 20, (dt) => {
      swarm.update(land, dt);
    });
    expect(swarm.drawn).toBe(true);
    // Outside the glass, on the side that it came from.
    expect(swarm.at[0]).toBeGreaterThan(8);
    expect(swarm.at[0]).toBeLessThan(10);
    land.lamps = [];
    live(land, 25, (dt) => {
      swarm.update(land, dt);
    });
    expect(flat(swarm.at, home.at)).toBeLessThan(0.5);
  });

  it('goes dark all at once when somebody runs through it', () => {
    const { land, swarm } = dusk();
    come(land, [0, 0, 1], 6);
    let hushes = 0;
    live(land, 1, (dt) => {
      swarm.update(land, dt);
      if (swarm.hush) hushes++;
    });
    expect(hushes).toBe(1);
    expect(swarm.light).toBeLessThan(0.05);
  });
});

describe('an animal that drifts', () => {
  const ground: Ground = { at: [0, 1, 0], radius: 3, count: 1 };
  const misty = () => {
    const land = country();
    land.mist = 1;
    return { land, one: new Bell(ground, 1) };
  };

  it('is not there on a clear day', () => {
    const land = country();
    const one = new Bell(ground, 1);
    live(land, 30, (dt) => {
      one.update(land, dt);
    });
    expect(one.size).toBe(0);
  });

  it('swells out of the ground in mist, lets go, and leaves with it', () => {
    const { land, one } = misty();
    live(land, 30, (dt) => {
      one.update(land, dt);
    });
    expect(one.mood).toBe('loose');
    expect(one.position[1]).toBeGreaterThan(1.8);
    expect(one.position[1]).toBeLessThan(6);
    land.mist = 0;
    live(land, 14, (dt) => {
      one.update(land, dt);
    });
    expect(one.size).toBe(0);
  });

  it('is pushed aside, and rings once for one touch', () => {
    const { land, one } = misty();
    live(land, 30, (dt) => {
      one.update(land, dt);
    });
    const at = [...one.position] as Point;
    land.visitor.position[1] = at[1];
    come(land, [at[0] - 0.8, 0, at[2]], 1);
    let rang = 0;
    live(land, 1, (dt) => {
      one.update(land, dt);
      if (one.chime) rang++;
    });
    expect(rang).toBe(1);
    expect(one.position[0]).toBeGreaterThan(at[0] + 0.2);
  });
});

describe('an animal that rings', () => {
  const home: Ground = { at: [0, 1, 0], radius: 3, count: 1 };
  const lives = (land: Weather, one: Ringer, seconds: number) => {
    let rang = 0;
    live(land, seconds, (dt) => {
      expect(one.update(land, dt)).toBe(true);
      if (one.rings) rang++;
    });
    return rang;
  };

  it('grazes on its own ground, a few steps at a time', () => {
    const land = country();
    const one = new Ringer(home, 1);
    let [gone, still] = [0, 0];
    live(land, 120, (dt) => {
      const [x, , z] = one.walker.position;
      one.update(land, dt);
      const step = Math.hypot(one.walker.position[0] - x, one.walker.position[2] - z);
      gone += step;
      if (step < 1e-4) still += dt;
      expect(flat(one.walker.position, home.at)).toBeLessThan(home.radius + 0.1);
    });
    expect(gone).toBeGreaterThan(3);
    expect(still).toBeGreaterThan(30);
  });

  it('shuts and rings once when somebody comes, and gets up for whoever keeps still', () => {
    const land = country();
    const one = new Ringer(home, 1);
    lives(land, one, 1);
    const [x, , z] = one.walker.position;
    come(land, [x, 0, z + 2], 1);
    expect(lives(land, one, 6)).toBe(1);
    expect(one.down).toBe(1);
    expect(one.walker.speed).toBeLessThan(0.01);
    come(land, [x, 0, z + 2]);
    expect(lives(land, one, 7)).toBe(0);
    expect(one.down).toBe(0);
    // It knows them now, until they move.
    lives(land, one, 10);
    expect(one.down).toBe(0);
    land.visitor.speed = 1;
    lives(land, one, 1);
    expect(one.down).toBe(1);
  });

  it('minds a runner from further off than somebody who walks', () => {
    for (const [speed, down] of [
      [1.5, 0],
      [5, 1],
    ] as const) {
      const land = country();
      const one = new Ringer(home, 2);
      lives(land, one, 0.1);
      come(land, [one.walker.position[0], 0, one.walker.position[2] + 5], speed);
      lives(land, one, 1);
      expect(one.down).toBe(down);
    }
  });

  it('answers a whistle with a note, and only shuts at an alarm', () => {
    for (const [call, rings] of [
      ['twice', 1],
      ['thrice', 1],
    ] as const) {
      const land = country();
      const one = new Ringer(home, 3);
      lives(land, one, 0.5);
      land.around = { ...nobody, whistles: [{ call, position: [4, 1, 4] }] };
      one.update(land, STEP);
      land.around = nobody;
      expect(lives(land, one, 3)).toBe(rings);
      expect(one.down).toBe(call === 'thrice' ? 1 : 0);
    }
  });

  it('is not there without rock to stand on', () => {
    expect(
      new Ringer(home, 1).update(
        country(() => null),
        STEP,
      ),
    ).toBe(false);
  });
});

it('builds every body finite, at the size that it should be', () => {
  const widest: Record<keyof typeof looks, readonly [number, number]> = {
    burrows: [0.25, 0.8],
    mouth: [0.3, 1.4],
    wades: [0.8, 3.5],
    comes_with_rain: [0.3, 0.9],
    soars: [2.2, 3.2],
    drifts: [0.6, 3],
    stands_ground: [2.4, 4.5],
    rings_rock: [0.45, 0.75],
  };
  for (const [name, [least, most]] of Object.entries(widest)) {
    const geometry = looks[name as keyof typeof looks].body();
    const points = geometry.getAttribute('position');
    expect(points.count, name).toBeGreaterThan(20);
    // There are only ever three of the one that lives on the rock, and people sit down beside it. Of
    // those that wade there are three as well, each with rings of lamps under its shells.
    const limits: Partial<Record<string, number>> = { rings_rock: 4800, wades: 9800 };
    expect(points.count, name).toBeLessThan(limits[name] ?? 4200);
    expect(
      Array.from(points.array).every((value) => Number.isFinite(value)),
      name,
    ).toBe(true);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox ?? {};
    const size = min && max ? Math.max(max.x - min.x, max.y - min.y, max.z - min.z) : 0;
    expect(size, name).toBeGreaterThan(least);
    expect(size, name).toBeLessThan(most);
    geometry.dispose();
  }
  const shed = shedCase();
  expect(Array.from(shed.getAttribute('position').array).every(Number.isFinite)).toBe(true);
  shed.dispose();
});
