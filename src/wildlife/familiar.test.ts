import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../contracts';
import { Walls } from '../core/walls';
import { Bed } from './beds';
import { Familiar, Familiars } from './familiar';
import { nobody, type Presence } from './neighbours';
import { Pasture } from './pasture';
import { apart } from './sea';
import { Shoal } from './shoal';
import { Sidler } from './sidler';
import { Wick } from './wick';

const STEP = 1 / 30;
const BED = -16;
const HOUR = 3600;

const somebody = () => ({
  position: [500, -8, 0] as [number, number, number],
  velocity: [0, 0, 0] as [number, number, number],
  ...{ speed: 0, near: true, under: true, craft: false, noise: 0, cover: 0, quiet: 1, rest: 0 },
});
const water = () => ({
  visitor: somebody(),
  around: { ...nobody, hunters: [] as Presence[] },
  ...{ lamps: [], dark: 0, night: 0, time: 0, still: false, walls: new Walls() },
  ...{ floor: () => BED, stir: () => undefined, halo: () => undefined },
});
type Water = ReturnType<typeof water>;
const stand = (sea: Water, at: Vec3, rest = 100) => {
  for (const k of [0, 1, 2] as const) sea.visitor.position[k] = at[k];
  sea.visitor.rest = rest;
};
const friend = (known = 1) => Object.assign(new Familiar(), { learned: known, known });
function run(sea: Water, seconds: number, each: (t: number) => void): void {
  for (let t = 0; t < seconds; t += STEP) {
    sea.time += STEP;
    each(t);
  }
}

describe('what they learn', () => {
  const here: Vec3 = [10, -12, 10];
  /** So many seconds with one kind, `far` metres off. */
  const spend = (all: Familiars, kind: string, seconds: number, far: number, who = somebody()) => {
    for (let t = 0; t < seconds; t += 0.5) {
      all.of(kind, here).meets(far);
      all.learn(who, 0.5);
    }
    return all.of(kind, here);
  };

  it('takes them hours, and never quite ends', () => {
    const all = new Familiars();
    expect(spend(all, 'shoals', 300, 4).known).toBeLessThan(0.12);
    expect(spend(all, 'shoals', HOUR, 4).known).toBeGreaterThan(0.6);
    expect(spend(all, 'shoals', 3 * HOUR, 4).known).toBeGreaterThan(0.9);
    expect(all.of('shoals', here).known).toBeLessThan(1);
  });

  it('is only about the place they live in, and other kinds there take a hint from it', () => {
    const all = new Familiars();
    spend(all, 'shoals', 2 * HOUR, 4);
    const other = spend(all, 'furls', 60, 17.9);
    expect(other.learned).toBeLessThan(0.01);
    expect(other.known).toBeGreaterThan(0.25);
    expect(other.known).toBeLessThan(0.4);
    expect(all.of('shoals', [400, -12, 10]).known).toBe(0);
  });

  it('teaches nothing in a hurry, and less from a hull or through a window', () => {
    const learned = (change: object) =>
      spend(new Familiars(), 'shoals', 600, 4, { ...somebody(), ...change }).learned;
    const usual = learned({});
    expect(learned({ speed: 3.2 })).toBe(0);
    expect(learned({ speed: 2.4 })).toBeLessThan(0.5 * usual);
    expect(learned({ craft: true })).toBeLessThan(0.5 * usual);
    expect(learned({ near: false })).toBeLessThan(0.4 * usual);
    expect(learned({ near: false })).toBeGreaterThan(0);
    expect(learned({ near: false, under: false })).toBe(0);
  });

  it('is shaken at once by haste and motors, and mostly comes back', () => {
    const all = new Familiars();
    const { learned, known } = spend(all, 'shoals', 2 * HOUR, 4);
    const one = spend(all, 'shoals', 3, 4, { ...somebody(), speed: 4 });
    expect(one.known).toBeLessThan(0.4 * known);
    expect(one.learned).toBeGreaterThan(0.95 * learned);
    expect(spend(all, 'shoals', 100, 8).known).toBeGreaterThan(0.9 * known);
    // Far off, the same haste is nobody's business, but a motor is.
    spend(all, 'shoals', 3, 15, { ...somebody(), speed: 4 });
    expect(one.shaken).toBe(0);
    spend(all, 'shoals', 3, 15, { ...somebody(), craft: true, speed: 4, noise: 0.9 });
    expect(one.shaken).toBeGreaterThan(0.9);
  });

  it('is over by the time that somebody comes back', () => {
    const all = new Familiars();
    const { known } = spend(all, 'shoals', 2 * HOUR, 4);
    const one = spend(all, 'shoals', 3, 4, { ...somebody(), speed: 4 });
    spend(all, 'shoals', 120, 90);
    expect(one.shaken).toBe(1);
    spend(all, 'shoals', 1, 20);
    expect(one.shaken).toBe(0);
    expect(one.known).toBeGreaterThan(0.95 * known);
  });

  it('is undone by whoever drives into them', () => {
    const all = new Familiars();
    const { learned } = spend(all, 'shoals', 2 * HOUR, 4);
    spend(all, 'shoals', 20, 2, { ...somebody(), craft: true, speed: 8, noise: 0.9 });
    expect(all.of('shoals', here).learned).toBeLessThan(0.3 * learned);
  });

  it('is kept in a save that stays small', () => {
    const all = new Familiars();
    spend(all, 'shoals', 2 * HOUR, 4);
    for (let i = 0; i < 400; i++) all.of('shoals', [i * 64, 0, 0]);
    const keeper = all.saveProvider();
    const text = JSON.stringify(keeper.capture());
    expect(text.length).toBeLessThan(120);
    const next = new Familiars();
    const before = next.of('shoals', here);
    next.saveProvider().restore(keeper.parse(JSON.parse(text)));
    expect(before.known).toBeCloseTo(all.of('shoals', here).learned, 2);
    // And what nobody met in between is still there after that.
    const again = new Familiars();
    again.saveProvider().restore(keeper.parse(JSON.parse(text)));
    expect(again.saveProvider().capture()).toEqual(keeper.capture());
    keeper.reset?.();
    expect(all.of('shoals', here).known).toBe(0);
    expect(keeper.capture()).toEqual({ known: {}, before: [] });
  });

  it('is guessed for an old save, by how long somebody has lived there', () => {
    const all = new Familiars();
    const [near, far] = [all.of('shoals', here), all.of('shoals', [600, -12, 600])];
    all.saveProvider().reset?.();
    expect(all.unwritten).toBe(true);
    all.suppose([
      { at: here, seconds: 8 * HOUR },
      { at: [600, 0, 600], seconds: 0 },
    ]);
    expect(all.unwritten).toBe(false);
    expect(near.known).toBeGreaterThan(0.4);
    expect(near.known).toBeLessThanOrEqual(0.6);
    expect(far.known).toBe(0);
    // Whoever is only met later knew them as well, and so do they after the next start.
    expect(all.of('furls', here).known).toBe(near.known);
    const next = new Familiars();
    next.saveProvider().restore(all.saveProvider().capture());
    expect(next.of('mows_beds', here).known).toBe(near.known);
  });
});

describe('what they do about it', () => {
  /** How near the nearest of a school comes in the second half of a minute beside somebody still. */
  const school = (known: number, rest: number) => {
    const [sea, one] = [water(), new Shoal([0, -9, 0], 6, 50, 1)];
    one.familiar = friend(known);
    stand(sea, [9, -9, 0], rest);
    const me = { position: sea.visitor.position, reach: 1.5, person: true as const };
    let round = 0;
    run(sea, 60, () => {
      one.update(sea, STEP, [me]);
      round = Math.max(round, one.company);
    });
    return { sea, one, round };
  };

  it('has a school come over and go round somebody it knows, for a while', () => {
    expect(school(0, 100).round).toBe(0);
    expect(school(1, 1).round).toBe(0);
    const { sea, one, round } = school(1, 100);
    expect(round).toBe(1);
    // It has gone home again, and does not come back at once.
    expect(one.company).toBe(0);
    let nearest = Infinity;
    run(sea, 20, () => {
      one.update(sea, STEP, []);
      nearest = Math.min(nearest, one.company);
    });
    expect(nearest).toBe(0);
  });

  it('keeps clear water round their head meanwhile, and is all round them', () => {
    const { sea, one } = { sea: water(), one: new Shoal([0, -9, 0], 6, 50, 1) };
    one.familiar = friend();
    stand(sea, [7, -9, 0]);
    const me = { position: sea.visitor.position, reach: 1.5, person: true as const };
    run(sea, 22, () => {
      one.update(sea, STEP, [me]);
    });
    const [x, y, z] = sea.visitor.position;
    const sides = new Set<number>();
    for (let i = 0; i < one.count; i++) {
      const [px = 0, py = 0, pz = 0] = one.body.subarray(i * 6, i * 6 + 3);
      expect(Math.hypot(px - x, py - y, pz - z)).toBeGreaterThan(0.6);
      sides.add(Math.floor(((Math.atan2(px - x, pz - z) + Math.PI) / (2 * Math.PI)) * 4));
    }
    expect(sides.size).toBeGreaterThanOrEqual(4);
    expect(apart(one.middle, sea.visitor.position)).toBeLessThan(1.5);
  });

  const herd = () => new Pasture({ at: [0, BED + 0.8, 0], radius: 16, count: 6 }, 1);

  it('sends one of the young to look at somebody who keeps still, and calls it back', () => {
    const [sea, one] = [water(), herd()];
    stand(sea, [4, BED + 1.5, 6]);
    run(sea, 25, () => {
      one.update(sea, STEP);
    });
    expect(one.scout).toBe(-1);
    one.familiar = friend(0.8);
    let least = Infinity;
    run(sea, 25, () => {
      one.update(sea, STEP);
      const scout = one.each[one.scout];
      if (!scout) return;
      expect(scout.young).toBe(true);
      least = Math.min(least, apart(scout.rover.position, sea.visitor.position));
    });
    expect(least).toBeLessThan(2.3);
    expect(least).toBeGreaterThan(1.1);
    expect(one.mood).toBe('grazing');
    sea.visitor.rest = 0;
    one.update(sea, STEP);
    expect(one.scout).toBe(-1);
  });

  it('takes a friend into the middle when something hunts, and nobody else', () => {
    const off = (known: number) => {
      const [sea, one] = [water(), herd()];
      one.familiar = friend(known);
      stand(sea, [6, BED + 1.5, 3], 0);
      sea.around.hunters.push({ position: [-3, BED + 2, -9], reach: 8 });
      run(sea, 7, () => {
        one.update(sea, STEP);
      });
      expect(one.mood).toBe('closing');
      const [x, , z] = sea.visitor.position;
      return Math.hypot(one.middle[0] - x, one.middle[2] - z);
    };
    expect(off(1)).toBeLessThan(0.6);
    expect(off(0)).toBeGreaterThan(2);
  });

  it('has rooted ones bend over to somebody, and stay out under their hand', () => {
    const [sea, bed] = [water(), new Bed([0, 0, 0], 5, 30, 1, () => BED)];
    const [one] = bed.each;
    if (!one) throw new Error('Nothing grows here');
    const at: Vec3 = [one.at[0] + 0.5, one.at[1] + 0.8, one.at[2]];
    stand(sea, at);
    run(sea, 30, () => {
      bed.update(sea, STEP);
    });
    expect(one.out).toBeLessThan(0.2);
    expect(bed.each.every(({ lean }) => !lean[0] && !lean[1])).toBe(true);
    bed.familiar = friend();
    run(sea, 30, () => {
      bed.update(sea, STEP);
    });
    expect(one.out).toBeGreaterThan(0.45);
    const leans = bed.each.filter(({ lean }) => Math.hypot(...lean) > 0.05);
    expect(leans.length).toBeGreaterThan(3);
    for (const { at: p, lean } of leans)
      expect(lean[0] * (at[0] - p[0]) + lean[1] * (at[2] - p[2])).toBeGreaterThan(0);
    sea.visitor.near = false;
    run(sea, 30, () => {
      bed.update(sea, STEP);
    });
    expect(bed.each.every(({ lean }) => !lean[0] && !lean[1])).toBe(true);
  });

  it('brings those that visit hulls to somebody without one', () => {
    const near = (known: number) => {
      const [sea, one] = [water(), new Sidler([0, -10, 0], 5, 1)];
      one.familiar = friend(known);
      stand(sea, [9, -10, 0]);
      run(sea, 25, () => {
        one.update(sea, STEP);
      });
      return one.mood;
    };
    expect(near(0)).toBe('idling');
    expect(near(0.8)).toBe('beside');
  });

  it('brings those of the night to somebody who sits in the dark', () => {
    const mood = (known: number) => {
      const sea = Object.assign(water(), { dark: 1, night: 1 });
      const one = new Wick(1);
      one.familiar = friend(known);
      stand(sea, [0, -8, 0]);
      run(sea, 30, () => {
        one.update(sea, STEP);
      });
      return { mood: one.mood, far: apart(one.rover.position, sea.visitor.position) };
    };
    expect(mood(0).mood).toBe('roaming');
    expect(mood(0.9).mood).toBe('drawn');
    expect(mood(0.9).far).toBeLessThan(3.2);
  });
});
