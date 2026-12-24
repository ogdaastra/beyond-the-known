import { beforeEach, describe, expect, it } from 'vitest';
import { seams, place } from '../../src/expedition/horizon-plan';
import {
  BRIM,
  CIRCUITS,
  fitness,
  HorizonWorks,
  RESTART,
  Telegraph,
  type Condition,
} from '../../src/expedition/horizon-works';

let ship: Condition;
let works: HorizonWorks;
beforeEach(() => {
  ship = {
    ...{ stage: 4, rising: 0, stopped: false, leaks: [], bilge: 0, hull: 1 },
    circuits: { drive: true, pumps: true, house: true, bay: true },
  };
  works = new HorizonWorks(ship);
});
/** Seconds go by with the sea this high over the line she floats to. Returns the charge used. */
function run(seconds: number, level = 0, cell = true, lights = false): number {
  let used = 0;
  for (let i = 0; i < seconds * 60; i++) used += works.step(1 / 60, level, cell, lights);
  return used;
}
const live = () => CIRCUITS.filter((circuit) => works.on[circuit]);

describe('her circuits', () => {
  it('carry current, and cost less with fewer of them on', () => {
    const all = run(10);
    expect(live()).toEqual([...CIRCUITS]);
    works.flip('house');
    expect(run(10)).toBeLessThan(all / 1.5);
    expect(works.on.house).toBe(false);
    expect(run(10, 0, true, true)).toBeGreaterThan(all);
  });

  it('all drop with the stop or a flat cell, and come back one after the other', () => {
    run(1);
    works.stop(true);
    expect(run(1)).toBe(0);
    expect(live()).toEqual([]);
    expect(works.handle).toBe(1);
    works.stop(false);
    const seen: number[] = [];
    for (let i = 0; i < 8; i++) {
      run(0.5);
      seen.push(live().length);
    }
    expect(seen).toEqual(seen.toSorted((a, b) => a - b));
    expect(new Set(seen).size).toBeGreaterThan(3);
    expect(seen.at(-1)).toBe(4);
    expect(works.restarting).toBe(false);
    expect(RESTART).toBeCloseTo(3.6);
    run(1, 0, false);
    expect(live()).toEqual([]);
    // A breaker that somebody threw stays as they left it.
    works.flip('drive');
    works.stop(true);
    works.stop(false);
    run(5);
    expect(live()).toEqual(['pumps', 'house', 'bay']);
  });

  it('grow with her stages', () => {
    const at = (stage: number) => {
      ship.stage = stage;
      run(0.1);
      return live().length;
    };
    expect([at(1), at(2), at(3), at(4)]).toEqual([1, 2, 4, 4]);
    expect(fitness(1).depth).toBe(0);
    expect(fitness(2).depth).toBe(25);
    expect(fitness(3).depth).toBeNull();
    expect(fitness(3).rooms).toBe(false);
  });
});

describe('her hull', () => {
  it('opens the seam nearest to a hard blow, and no seam at all for a light one', () => {
    expect(works.struck([0, 0, 0], 0.01)).toBeNull();
    for (const [i, { at }] of seams.entries()) {
      const fresh = new HorizonWorks({ ...ship, leaks: [] });
      const [x, y, z] = place(at);
      expect(fresh.struck([x * 1.3, y, z + 0.4], 0.1)).toBe(i);
      expect(fresh.leaking).toBe(true);
    }
    // One that is nearly gone gives way at a touch.
    ship.hull = 0.3;
    expect(works.struck([0, 0, 0], 0.01)).not.toBeNull();
  });

  it('floods through an open seam, faster the deeper she lies, and not at all once it is shut', () => {
    works.flip('pumps');
    works.open(1, 1);
    run(20, 10);
    const shallow = ship.bilge;
    expect(shallow).toBeGreaterThan(0.02);
    ship.bilge = 0;
    run(20, 24);
    expect(ship.bilge).toBeGreaterThan(shallow * 1.5);
    const before = ship.bilge;
    expect(works.seal(1)).toBe(true);
    expect(works.seal(1)).toBe(false);
    run(5, 24);
    expect(ship.bilge).toBeLessThan(before);
    // Nothing comes in over the waterline.
    works.open(0, 1);
    ship.bilge = 0;
    run(10, 0);
    expect(ship.bilge).toBe(0);
    expect(works.spray(0, 0)).toBe(0);
    expect(works.spray(0, 30)).toBeGreaterThan(0.9);
  });

  it('is kept dry by the pumps through one leak, but not through three', () => {
    works.open(0, 1);
    run(60, 14);
    expect(ship.bilge).toBeLessThan(0.01);
    works.open(2, 1);
    works.open(4, 1);
    run(600, 40);
    expect(ship.bilge).toBeCloseTo(BRIM);
    expect(works.weight).toBe(1);
    for (const i of [0, 2, 4]) works.seal(i);
    run(180, 40);
    expect(ship.bilge).toBe(0);
  });

  it('goes up a stage at a time, and ends where it ends', () => {
    ship.stage = 3;
    expect(works.raise(1, 25)).toBe(false);
    ship.rising = 0.001;
    let done = 0;
    for (let i = 0; i < 30; i++) done += Number(works.raise(1, 25));
    expect(done).toBe(1);
    expect(ship).toMatchObject({ stage: 4, rising: 0 });
  });
});

describe('her telegraph', () => {
  it('moves a notch for a tap, runs while a key is held, and catches at stop', () => {
    const lever = new Telegraph();
    const hold = (way: number, seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) lever.step(1 / 60, way);
      lever.step(1 / 60, 0);
      return lever.lever;
    };
    expect(hold(1, 0.1)).toBe(0.25);
    expect(hold(1, 0.1)).toBe(0.5);
    expect(hold(1, 2)).toBe(1);
    expect(hold(-1, 0.1)).toBe(0.75);
    // However long it is held, it does not go from ahead to astern in one go.
    expect(hold(-1, 5)).toBe(0);
    expect(hold(-1, 0.1)).toBe(-0.25);
    expect(hold(-1, 5)).toBe(-1);
    expect(hold(1, 5)).toBe(0);
  });
});
