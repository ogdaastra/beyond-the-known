import { describe, expect, it } from 'vitest';
import { Walls } from '../core/walls';
import type { Vec3 } from '../contracts';
import { Falls, SCRAPS } from './falls';
import { flat, type Footing, type Ground } from './land';
import { nobody, type Presence } from './neighbours';
import { openLooks } from './open-bodies';
import { Pack } from './pack';
import { Pasture } from './pasture';
import { Picker } from './picker';
import { Folding, Hearing, Rising } from './schools';
import { apart } from './sea';
import { Shoal } from './shoal';
import { Tagalong } from './tagalong';

const STEP = 1 / 30;
const BED = -16;

/** Open water over a level bed, with somebody a long way off. */
const water = (bed = BED) => ({
  visitor: {
    position: [500, -8, 0] as [number, number, number],
    velocity: [0, 0, 0] as [number, number, number],
    speed: 0,
    near: true,
    under: true,
    craft: false,
    noise: 0,
    cover: 0,
    quiet: 1,
  },
  around: { ...nobody, hunters: [] as Presence[] },
  lamps: [],
  dark: 0,
  night: 0,
  time: 0,
  still: false,
  walls: new Walls(),
  floor: () => bed,
  stir: () => undefined,
  halo: () => undefined,
});
type Water = ReturnType<typeof water>;
const land: Footing = { floor: () => BED, clear: () => true };
const ground = (count: number, y = BED + 6, radius = 10): Ground => ({
  at: [0, y, 0],
  radius,
  count,
});

/** Runs something for so many seconds. */
function run(sea: Water, seconds: number, each: (t: number) => void): void {
  for (let t = 0; t < seconds; t += STEP) {
    sea.time += STEP;
    each(t);
  }
}
const gap = (sea: Water, at: Vec3) => apart(at, sea.visitor.position);
const stand = (sea: Water, at: Vec3) => {
  for (const k of [0, 1, 2] as const) sea.visitor.position[k] = at[k];
};

describe('those that crop the beds', () => {
  const herd = () => new Pasture(ground(6, BED + 0.8, 16), 1);

  it('keep their heads down by day, and let somebody slow come close', () => {
    const [sea, one] = [water(), herd()];
    let mouthfuls = 0;
    stand(sea, [0, BED + 2, 7]);
    run(sea, 40, () => {
      one.update(sea, STEP);
      mouthfuls += one.each.filter(({ crops }) => crops).length;
    });
    expect(one.mood).toBe('grazing');
    expect(mouthfuls).toBeGreaterThan(10);
    for (const { rover } of one.each) expect(rover.position[1] - BED).toBeLessThan(2.2);
  });

  it('put the young in the middle when something hunts, and calm down again', () => {
    const [sea, one] = [water(), herd()];
    run(sea, 8, () => {
      one.update(sea, STEP);
    });
    const lead = one.each[0]?.rover.position ?? [0, 0, 0];
    sea.around.hunters.push({ position: [lead[0] + 5, lead[1], lead[2]], reach: 8 });
    run(sea, 6, () => {
      one.update(sea, STEP);
    });
    expect(one.mood).toBe('closing');
    const off = (young: boolean) =>
      one.each
        .filter((each) => each.young === young)
        .map(({ rover }) => flat(rover.position, one.middle));
    expect(Math.max(...off(true))).toBeLessThan(Math.min(...off(false)));
    sea.around.hunters.length = 0;
    run(sea, 12, () => {
      one.update(sea, STEP);
    });
    expect(one.mood).toBe('grazing');
  });

  it('leave the bed at night, and hang nose up', () => {
    const [sea, one] = [water(), herd()];
    sea.dark = sea.night = 1;
    run(sea, 60, () => {
      one.update(sea, STEP);
    });
    expect(one.mood).toBe('asleep');
    for (const { rover } of one.each) {
      expect(rover.position[1] - BED).toBeGreaterThan(5);
      expect(rover.nose[1]).toBeGreaterThan(0.85);
    }
  });
});

describe('those that clear up', () => {
  it('all go to what comes down, and carry it away', () => {
    const [sea, falls] = [water(), new Falls()];
    const all = Array.from({ length: 5 }, (_, i) => new Picker(ground(5, BED), i));
    run(sea, 1, () => {
      for (const one of all) one.update(land, falls, sea.visitor, STEP);
    });
    falls.drop([2, BED + 3, 1]);
    let most = 0;
    let carried = false;
    run(sea, 60, () => {
      falls.update(sea, STEP);
      for (const one of all) one.update(land, falls, sea.visitor, STEP);
      most = Math.max(most, all.filter(({ mood }) => mood === 'fetching').length);
      carried ||= all.some(({ load }) => load !== null);
    });
    expect(most).toBe(5);
    expect(carried).toBe(true);
    expect(falls.scraps).toHaveLength(0);
  });

  it('lie flat for haste, and drop what they had', () => {
    const [sea, falls] = [water(), new Falls()];
    const one = new Picker(ground(1, BED), 0);
    run(sea, 0.1, () => {
      one.update(land, falls, sea.visitor, STEP);
    });
    falls.drop(one.walker.position);
    run(sea, 4, () => {
      falls.update(sea, STEP);
      one.update(land, falls, sea.visitor, STEP);
    });
    expect(one.load).not.toBeNull();
    const [x, y, z] = one.walker.position;
    stand(sea, [x + 1, y + 1, z]);
    sea.visitor.speed = 3;
    one.update(land, falls, sea.visitor, STEP);
    expect(one.mood).toBe('tucked');
    expect(one.load).toBeNull();
    expect(falls.scraps[0]?.taken).toBe(false);
  });

  it('dig themselves in before a storm, but not into a roof', () => {
    const [sea, falls] = [water(), new Falls()];
    const [below, above] = [
      new Picker(ground(1, BED), 0),
      new Picker(ground(1, BED), 0, { ...land, clear: () => true }),
    ];
    run(sea, 6, () => {
      for (const one of [below, above]) one.update(one.land ?? land, falls, sea.visitor, STEP, 1);
    });
    expect([below.dug, above.dug]).toEqual([1, 0]);
    expect(above.tuck).toBeGreaterThan(0.9);
  });

  it('give up on what they cannot get at, and do not set out for it again at once', () => {
    const [sea, falls] = [water(), new Falls()];
    // Just enough room to stand.
    const shut = { ...land, clear: (x: number, z: number) => Math.hypot(x, z) < 0.2 };
    const one = new Picker({ ...ground(1, BED), radius: 0.1 }, 0);
    falls.drop([4, BED + 0.5, 0]);
    let sets = 0;
    run(sea, 20, () => {
      falls.update(sea, STEP);
      one.update(shut, falls, sea.visitor, STEP);
      if (one.found) sets++;
    });
    expect(sets).toBe(1);
  });

  it('only want what lies on their own roof, if they live on one', () => {
    const falls = new Falls();
    const roof = { ...land, clear: (x: number, z: number) => Math.hypot(x, z) < 2 };
    const [below, on, beside] = [
      falls.drop([1, 0, 0]),
      falls.drop([1.5, 3, 0]),
      falls.drop([3, 3, 0]),
    ];
    on.lies = on.roofed = beside.lies = beside.roofed = true;
    expect(falls.find([0, 3, 0], 30, roof)).toBe(on);
    expect(falls.find([0, 0, 0], 30)).toBe(below);
  });

  it('never have more to do than can be drawn', () => {
    const falls = new Falls();
    for (let i = 0; i < SCRAPS + 9; i++) falls.drop([i, 0, 0]);
    expect(falls.scraps).toHaveLength(SCRAPS);
  });
});

describe('those that hunt together', () => {
  const hunt = (sea: Water, seconds: number) => {
    const shoal = new Shoal([20, BED + 7, 0], 6, 30, 1);
    const pack = new Pack(ground(4, BED + 7), 0);
    const acts: string[] = [];
    let tight = Infinity;
    run(sea, seconds, () => {
      shoal.update(sea, STEP, []);
      pack.update(sea, STEP, [shoal]);
      if (pack.act) acts.push(pack.act);
      if (pack.mood !== 'driving') return;
      let sum = 0;
      for (let i = 0; i < 30; i++)
        sum += Math.hypot(
          (shoal.body[i * 6] ?? 0) - shoal.middle[0],
          (shoal.body[i * 6 + 2] ?? 0) - shoal.middle[2],
        );
      tight = Math.min(tight, sum / 30);
    });
    return { acts, pack, tight };
  };

  it('drive a shoal into a ball, go through it in turn, and stop', () => {
    const { acts, pack, tight } = hunt(water(), 75);
    expect(acts[0]).toBe('call');
    expect(acts.filter((act) => act === 'catch').length).toBeGreaterThan(3);
    expect(tight).toBeLessThan(1.5);
    expect(pack.mood).toBe('resting');
  });

  it('do not hunt at night', () => {
    const sea = water();
    sea.dark = sea.night = 1;
    expect(hunt(sea, 40).acts).toEqual([]);
  });

  it('send one to look at somebody, and never touch them', () => {
    const sea = water();
    const pack = new Pack(ground(4, BED + 7), 0);
    stand(sea, [4, BED + 7, 4]);
    let looked = 0;
    let least = Infinity;
    run(sea, 30, () => {
      pack.update(sea, STEP, []);
      if (pack.act === 'look') looked++;
      for (const { rover } of pack.each) least = Math.min(least, gap(sea, rover.position));
    });
    expect(looked).toBe(1);
    expect(least).toBeGreaterThan(1.5);
  });

  it('come close all together in the murk of a storm, touch nobody, and go from a light', () => {
    for (const lit of [false, true]) {
      const sea = water();
      const pack = new Pack(ground(4, BED + 7), 0);
      run(sea, 5, () => {
        pack.update(sea, STEP, []);
      });
      Object.assign(sea.around, { omen: 1, storm: 1 });
      stand(sea, [0, BED + 7, 21]);
      let [together, least, rounds, was] = [0, Infinity, 0, 0];
      run(sea, 60, () => {
        const [first] = pack.each;
        if (lit && pack.ring > 0 && first)
          Object.assign(sea, {
            lamps: [{ position: first.rover.position, metres: 20 }],
          });
        pack.update(sea, STEP, []);
        if (pack.ring > 0 && was <= 0) rounds++;
        was = pack.ring;
        const gaps = pack.each.map(({ rover }) => gap(sea, rover.position));
        if (gaps.every((one) => one < 6.5)) together += STEP;
        least = Math.min(least, ...gaps);
      });
      expect(rounds).toBe(1);
      expect(least).toBeGreaterThan(1.5);
      if (lit) expect(together).toBeLessThan(1);
      else expect(together).toBeGreaterThan(3);
    }
  });
});

describe('the one that comes along', () => {
  const meet = () => {
    const sea = water();
    const one = new Tagalong(ground(1, BED + 3, 6), 0);
    stand(sea, [6, BED + 4, 0]);
    const gaze: Vec3 = [0, 0, 1];
    run(sea, 14, () => {
      one.update(sea, STEP, gaze);
    });
    return { sea, one, gaze };
  };

  it('swims where it can be seen, and looks where they look', () => {
    const { sea, one, gaze } = meet();
    expect(one.mood).toBe('beside');
    expect(one.rover.position[2] - sea.visitor.position[2]).toBeGreaterThan(1.5);
    let same = 0;
    run(sea, 12, () => {
      one.update(sea, STEP, gaze);
      same = Math.max(same, one.rover.nose[2]);
    });
    expect(same).toBeGreaterThan(0.9);
  });

  it('is gone at one quick movement', () => {
    const { sea, one, gaze } = meet();
    sea.visitor.speed = 5;
    one.update(sea, STEP, gaze);
    expect(one.act).toBe('ink');
    const before = gap(sea, one.rover.position);
    sea.visitor.speed = 0;
    run(sea, 2, () => {
      one.update(sea, STEP, gaze);
    });
    expect(gap(sea, one.rover.position)).toBeGreaterThan(before + 5);
  });
});

describe('those that school', () => {
  it('stand still on the beat, all of them', () => {
    const sea = water();
    const one = new Folding(ground(20), 1);
    let stops = 0;
    let moved = 0;
    run(sea, 26, (t) => {
      const [x = 0, , z = 0] = one.shoal.body;
      one.update(sea, STEP, [], t % 12);
      if (one.stops) stops++;
      if (t % 12 > 1 && t % 12 < 2)
        moved = Math.max(
          moved,
          Math.hypot((one.shoal.body[0] ?? 0) - x, (one.shoal.body[2] ?? 0) - z),
        );
    });
    expect(stops).toBe(3);
    expect(moved).toBeLessThan(0.005);
  });

  it('come up with the dark, no faster than they can swim', () => {
    const sea = water(-300);
    const one = new Rising(ground(12, -28), 1);
    const eye: Vec3 = [0, -90, 0];
    one.update(sea, STEP, [], eye);
    const deep = one.shoal.home[1];
    expect(deep).toBeLessThan(-75);
    sea.dark = sea.night = 1;
    run(sea, 20, () => {
      one.update(sea, STEP, [], eye);
    });
    expect(one.way).toBe(1);
    expect(one.shoal.home[1]).toBeGreaterThan(deep + 15);
    expect(one.shoal.home[1]).toBeLessThan(deep + 30);
  });

  it('come to somebody quiet, and go dark at a noise', () => {
    const sea = water(-256);
    const one = new Hearing(ground(20, -246, 7), 1, -236);
    stand(sea, [9, -246, 0]);
    run(sea, 25, () => {
      one.update(sea, STEP, []);
    });
    expect(one.gathered).toBe(1);
    expect(apart(one.shoal.middle, sea.visitor.position)).toBeLessThan(4);
    expect(one.light).toBeGreaterThan(1);
    sea.visitor.noise = 1;
    one.update(sea, STEP, []);
    expect(one.hushed).toBe(true);
    run(sea, 0.5, () => {
      one.update(sea, STEP, []);
    });
    expect(one.light).toBeLessThan(0.05);
    for (let i = 0; i < 20; i++) expect(one.shoal.body[i * 6 + 1]).toBeLessThan(-236);
  });
});

it('keeps to what each body may cost', () => {
  const most = {
    mows_beds: 6500,
    clears_falls: 3900,
    drives_shoals: 3200,
    keeps_step: 3900,
    // Nobody ever sees two of these, and this one looks people in the eye.
    asks_for_touch: 7200,
    stops_dead: 1400,
    rises_at_dusk: 1200,
    hears_all: 1200,
  };
  // There are hundreds of each of these, so what counts is what the rest of them are drawn with.
  const mostFar: Partial<Record<string, number>> = {
    stops_dead: 180,
    rises_at_dusk: 160,
    hears_all: 230,
  };
  for (const [habit, look] of Object.entries(openLooks)) {
    for (const [body, limit] of [
      [look.body(), most[habit as keyof typeof most]],
      [look.far?.body(), mostFar[habit]],
    ] as const) {
      expect(!body, habit).toBe(limit === undefined);
      const corners = body?.index?.count ?? body?.getAttribute('position').count ?? 0;
      expect(corners / 3, habit).toBeLessThan(limit ?? 1);
      body?.dispose();
    }
  }
});
