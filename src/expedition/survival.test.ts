import { describe, expect, it } from 'vitest';
import { feelsLike, SUIT_METRES, Survival, type Surroundings } from './survival';
import { restMinutes } from './home-life';
import { whereabouts } from './field-bags';
import type { SurvivalMode } from '../contracts';

const bare = { insulation: 1, ratedMetres: 0, shielding: 0 };
const make = (mode: SurvivalMode = 'expedition', worn: Partial<typeof bare> = {}) => {
  const survival = new Survival(() => ({ ...bare, ...worn }));
  survival.choose(mode);
  return survival;
};
const day = { daylight: 0.9, rain: 0, wind: 0.1 };
const night = { daylight: 0, rain: 0, wind: 0.1 };
const storm = { daylight: 0, rain: 1, wind: 1 };
const land: Surroundings = {
  depth: 0,
  height: 4,
  inside: null,
  roof: false,
  vent: Infinity,
  ventReach: 1,
  airless: false,
  wet: 0,
  sky: day,
};
/** Seconds until something is true, one second at a time. */
const until = (survival: Survival, at: Surroundings, done: () => boolean, limit = 7200) => {
  let seconds = 0;
  for (; seconds < limit && !done(); seconds++) survival.step(1, at);
  return seconds;
};

describe('the cold', () => {
  it('never touches anybody in ordinary daylight', () => {
    const survival = make();
    until(survival, land, () => false, 1200);
    expect(survival.warmth).toBe(1);
  });

  it('takes many minutes of a clear night, and far fewer of a storm', () => {
    const calm = make();
    const seconds = until(calm, { ...land, sky: night }, () => calm.warmth < 0.2);
    expect(seconds / 60).toBeGreaterThan(6);
    expect(seconds / 60).toBeLessThan(12);
    const rough = make();
    const short = until(rough, { ...land, sky: storm }, () => rough.warmth < 0.2);
    expect(short / 60).toBeGreaterThan(2.5);
    expect(short).toBeLessThan(seconds * 0.6);
  });

  it('is kept off by a lining, a roof and a heated room', () => {
    const alone = make();
    const lined = make('expedition', { insulation: 2.5 });
    const covered = make();
    for (let s = 0; s < 150; s++) {
      alone.step(1, { ...land, sky: storm });
      lined.step(1, { ...land, sky: storm });
      covered.step(1, { ...land, sky: storm, roof: true });
    }
    expect(1 - lined.warmth).toBeCloseTo((1 - alone.warmth) / 2.5, 3);
    expect(covered.warmth).toBeGreaterThan(alone.warmth);
    const seconds = until(alone, { ...land, sky: storm, inside: 'warm' }, () => alone.warmth === 1);
    expect(seconds).toBeLessThan(60);
  });

  it('leaves whoever finds any roof in a storm, but not as fast as a heated room', () => {
    const minutes = (at: Partial<Surroundings>) => {
      const survival = make();
      until(survival, { ...land, sky: storm, wet: 1 }, () => survival.warmth < 0.3);
      return until(survival, { ...land, sky: storm, ...at }, () => survival.warmth === 1) / 60;
    };
    // Soaked, at night, high up and in the worst of it.
    const cave = minutes({ roof: true, wet: 1, height: 120 });
    expect(cave).toBeLessThan(6);
    expect(cave).toBeGreaterThan(3 * minutes({ inside: 'warm' }));
    expect(minutes({ wet: 1 })).toBe(120);
  });

  it('warns long before it harms, and gives time to act once it does', () => {
    const survival = make();
    const at = { ...land, sky: storm };
    const cold = until(survival, at, () => survival.warmth < 0.5);
    const empty = cold + until(survival, at, () => survival.warmth === 0);
    expect(empty - cold).toBeGreaterThan(90);
    expect(survival.condition).toBeGreaterThan(0.98);
    expect(until(survival, at, () => survival.condition === 0)).toBeGreaterThan(80);
  });

  it('cannot bring down anybody playing as an explorer', () => {
    const survival = make('explorer');
    until(survival, { ...land, sky: storm }, () => false, 3600);
    expect(survival.warmth).toBeCloseTo(0.25);
    expect(survival.condition).toBe(1);
  });
});

describe('a shove', () => {
  it('hurts, more in a harder mode, and never brings anybody down', () => {
    const left = (['explorer', 'expedition', 'survival'] as const).map((mode) => {
      const survival = make(mode);
      survival.knock(0.16);
      const once = survival.condition;
      for (let i = 0; i < 20; i++) survival.knock(0.16);
      expect(survival.condition).toBeGreaterThanOrEqual(0.2);
      return once;
    });
    expect(left[1]).toBeCloseTo(0.84);
    expect(left[0]).toBeGreaterThanOrEqual(left[1] ?? 0);
    expect(left[2]).toBeLessThan(left[1] ?? 0);
  });
});

describe('deep water', () => {
  it('leaves everything a bare suit has to reach alone', () => {
    const survival = make('survival');
    until(survival, { ...land, depth: 26 }, () => false, 60);
    expect(survival.strain).toBeNull();
    expect(survival.condition).toBe(1);
  });

  it('wears a suit down past its rating, faster the deeper it goes', () => {
    const near = make();
    const far = make();
    const slow = until(near, { ...land, depth: SUIT_METRES + 4 }, () => near.condition === 0);
    const fast = until(far, { ...land, depth: SUIT_METRES + 25 }, () => far.condition === 0);
    expect(near.strain).toBe('pressure');
    expect(slow).toBeGreaterThan(40);
    expect(fast).toBeGreaterThan(12);
    expect(fast).toBeLessThan(slow / 2);
    const plated = make('expedition', { ratedMetres: 42, shielding: 0.5 });
    plated.step(1, { ...land, depth: 68 });
    expect(plated.strain).toBeNull();
  });

  it('is warm near a hot spring and scalds right against it', () => {
    const at = { ...land, depth: 24, ventReach: 9 };
    expect(feelsLike({ ...at, vent: 20 })).toBeLessThan(8);
    expect(feelsLike({ ...at, vent: 4 })).toBeGreaterThan(14);
    const survival = make();
    survival.step(1, { ...at, vent: 4 });
    expect(survival.strain).toBeNull();
    survival.step(1, { ...at, vent: 1 });
    expect(survival.strain).toBe('heat');
    expect(until(survival, { ...at, vent: 1 }, () => survival.condition === 0)).toBeGreaterThan(30);
  });
});

describe('water that is not like the rest', () => {
  const at = { ...land, depth: 24 };
  const worn = (shielding: number) => make('expedition', { ratedMetres: 700, shielding });

  it('is warmer or colder by as much as it is told', () => {
    const plain = feelsLike(at);
    const like = (degrees: number) => feelsLike(at, { degrees, scald: 0, brine: 0 });
    expect(like(9)).toBeCloseTo(plain + 9);
    expect(like(-6)).toBeLessThan(plain);
  });

  it.each(['scald', 'brine'] as const)('harms by %s, and less through a better suit', (kind) => {
    const seconds = [0, 0.75, 0.94].map((shielding) => {
      const survival = worn(shielding);
      survival.bath[kind] = 1;
      survival.step(1, at);
      expect(survival.strain).toBe('heat');
      return until(survival, at, () => survival.condition === 0);
    });
    const [bare = 0, first = 0, last = 0] = seconds;
    // Nobody is gone before they could have swum out of it.
    expect(bare).toBeGreaterThan(15);
    expect(first).toBeGreaterThan(bare * 2);
    expect(last).toBeGreaterThan(first * 2);
  });

  it('is only what it was told last, and nothing once that is over', () => {
    const survival = worn(0);
    survival.bath.scald = 5;
    survival.step(1, at);
    expect(survival.condition).toBeLessThan(1);
    survival.bath.scald = 0;
    survival.step(1, at);
    expect(survival.strain).not.toBe('heat');
  });
});

describe('food and water', () => {
  it('only matter in the mode that asks for them', () => {
    const survival = make();
    until(survival, land, () => false, 3600);
    expect([survival.food, survival.water]).toEqual([1, 1]);
    expect(survival.take({ food: 0.4 })).toMatch(/feeds you/);
  });

  it('last a long while, and running out leaves minutes to put right', () => {
    const survival = make('survival');
    const thirsty = until(survival, land, () => survival.water === 0);
    expect(thirsty / 60).toBeGreaterThan(25);
    expect(until(survival, land, () => survival.condition === 0)).toBeGreaterThan(120);
    const again = make('survival');
    until(again, land, () => again.water < 0.3);
    until(again, { ...land, inside: 'warm' }, () => again.water > 0.95);
    expect(again.water).toBeGreaterThan(0.95);
  });

  it('are not emptied by a night asleep', () => {
    const survival = make('survival');
    survival.food = survival.water = 0.3;
    survival.rest(900, true);
    expect(survival.food).toBeGreaterThanOrEqual(0.15);
    expect(survival.water).toBeGreaterThanOrEqual(0.15);
  });
});

describe('supplies', () => {
  it('are refused when they would be wasted', () => {
    const survival = make('survival');
    expect(survival.take({ mend: 0.5 })).toMatch(/mending/);
    expect(survival.take({ warmth: 0.6 })).toMatch(/warm enough/);
    expect(survival.take({ water: 0.4 })).toMatch(/thirsty/);
    survival.condition = 0.3;
    survival.warmth = 0.1;
    survival.water = 0.4;
    expect(survival.needs()).toEqual(['warmth', 'mend', 'water']);
    expect(survival.take({ mend: 0.5 })).toBeNull();
    expect(survival.condition).toBeCloseTo(0.8);
    expect(survival.needs()).toEqual(['warmth', 'water']);
  });
});

describe('a good night', () => {
  it('is worth more in a better home, until it wears off', () => {
    const nights = [2, 3, 12, 26, 60].map((comfort) => {
      const survival = make();
      survival.refresh(restMinutes(comfort));
      return survival.fresh;
    });
    expect(nights[0]).toBe(0);
    expect(nights[1]).toBeGreaterThan(0.2);
    expect(nights[2]).toBeGreaterThan(nights[1] ?? 1);
    expect(nights.slice(3)).toEqual([1, 1]);
    const survival = make();
    survival.refresh(30);
    // A nap somewhere worse does not spoil it.
    survival.refresh(6);
    expect(survival.fresh).toBe(1);
    until(survival, land, () => survival.rested <= 0);
    expect(survival.fresh).toBe(0);
  });

  it('is still felt after a reload, and an older save has none of it', () => {
    const survival = make();
    survival.refresh(15);
    const provider = survival.saveProvider();
    const { slept, ...older } = provider.parse(provider.capture());
    expect(slept).toBe(0.5);
    provider.restore({ ...older, slept });
    expect(survival.fresh).toBe(0.5);
    provider.restore(older);
    expect(survival.fresh).toBe(0);
    expect(survival.rested).toBe(900);
  });
});

describe('the save', () => {
  it('has permanent death only where it was asked for', () => {
    const survival = make();
    const plain = survival.saveProvider().capture();
    expect(plain).not.toHaveProperty('oneLife');
    survival.oneLife = true;
    const provider = survival.saveProvider();
    const risky = provider.parse(provider.capture());
    provider.restore(plain);
    expect(survival.oneLife).toBe(false);
    provider.restore(risky);
    expect(survival.oneLife).toBe(true);
    provider.reset?.();
    expect(survival.oneLife).toBe(false);
  });

  it('carries every level, the mode and the bags across a reload', () => {
    const survival = make('survival');
    survival.warmth = 0.4;
    survival.food = 0.7;
    survival.bags.push({ position: [1, 2, 3], items: [{ item: 'itm_iron_slate', count: 4 }] });
    const provider = survival.saveProvider();
    const data = provider.parse(JSON.parse(JSON.stringify(provider.capture())));
    const other = make();
    other.saveProvider().restore(data);
    expect(other.saveProvider().capture()).toEqual(provider.capture());
    provider.reset?.();
    expect(survival.mode).toBe('expedition');
    expect(survival.bags).toEqual([]);
    expect(survival.warmth).toBe(1);
  });

  it('never loads into the moment of a collapse', () => {
    const survival = make();
    survival.condition = 0;
    const data = survival.saveProvider().capture();
    survival.saveProvider().restore(data);
    expect(survival.condition).toBeGreaterThan(0);
  });

  it('refuses a file with levels that cannot be', () => {
    const provider = make().saveProvider();
    expect(() => provider.parse({ ...provider.capture(), warmth: 3 })).toThrow();
    expect(() => provider.parse({ ...provider.capture(), mode: 'none' })).toThrow();
  });
});

describe('the way back to a field bag', () => {
  it('is told from where the explorer is standing and looking', () => {
    // Yaw 0 looks along -Z, and turning left adds to it.
    expect(whereabouts([0, 0, 0], 0, [0, 0, -40])).toBe('40 m straight ahead');
    expect(whereabouts([0, 0, 0], 0, [41, 0, 0])).toBe('40 m to the right');
    expect(whereabouts([0, 0, 0], Math.PI / 2, [-20, 0, 0])).toBe('20 m straight ahead');
    expect(whereabouts([0, 0, 0], Math.PI, [30, 0, -30])).toBe('40 m behind you, to the left');
    expect(whereabouts([5, 0, 5], -9, [6, 0, 5])).toBe('right here');
  });
});
