import { describe, expect, it } from 'vitest';
import { WellVoice } from './audio/well-voice';
import { Well } from './core';
import { footing, Structure, upright, Walls } from './core/walls';
import { HangingDrops } from './hanging-drops';
import { Parting, SHUTS, SIGNS, STAYS, type Company, type Mood } from './parting';
import { AGAIN, ASKS, FIRST, hasRoom, PartingTime, RESTS } from './parting-time';
import { StandingSea } from './standing-sea';
import { HEADS, WellVisitor } from './wildlife/well-visitor';

const flat = (deep: number) => () => -deep;

/** Lets the sea open round somebody who keeps still, and says when each part of it began. */
function run(
  deep: number,
  seconds: number,
  each: (parting: Parting, at: number) => void = () => 0,
) {
  const parting = new Parting();
  const company: Company = { eye: [3, 1.6 - deep, 2], along: [0, 0], bed: flat(deep), over: false };
  const began: Partial<Record<Mood, number>> = {};
  parting.begin(company);
  for (let at = 0; at < seconds; at += 0.05) {
    parting.update(0.05, company);
    began[parting.mood] ??= at;
    each(parting, at);
  }
  return { parting, began, company };
}

describe('Well', () => {
  it('is as wide as asked on the bed and at the top', () => {
    const well = new Well();
    well.shape(18, 20, 28);
    expect(well.radius(-18)).toBeCloseTo(20);
    expect(well.radius(0)).toBeCloseTo(28);
    expect(well.holds([19, -17.9, 0])).toBe(true);
    expect(well.holds([21, -17.9, 0])).toBe(false);
    expect(well.level(0, 0)).toBeLessThan(-18);
    expect(well.level(40, 0)).toBe(0);
  });

  it('is the open sea once it is shut', () => {
    const well = new Well();
    well.shape(18, 20, 28);
    well.shut();
    expect(well.level(0, 0)).toBe(0);
    expect(well.holds([0, -10, 0])).toBe(false);
  });
});

describe('Parting', () => {
  it.each([10, 18, 32])('opens down to a bed %i m deep, stays, and shuts again', (deep) => {
    const total = SIGNS + STAYS + 90;
    const { parting, began } = run(deep, total, (now) => {
      if (now.mood === 'open') expect(now.well.holds([3, 1.6 - deep, 2])).toBe(true);
      expect(Number.isFinite(now.well.foot + now.well.wide)).toBe(true);
    });
    const { opening = 0, open = 0, closing = 0, after = 0 } = began;
    expect(opening).toBeCloseTo(SIGNS, 0);
    expect(open - opening).toBeLessThan(32);
    expect(closing - open).toBeCloseTo(STAYS, 0);
    expect(after - closing).toBeCloseTo(SHUTS.holds + SHUTS.runs + SHUTS.fills, 0);
    expect(parting.busy).toBe(false);
    expect(parting.well.open).toBe(false);
  });

  it('never jumps', () => {
    let last: number | null = null;
    run(18, SIGNS + STAYS + 90, ({ well }) => {
      const level = well.level(3, 2);
      if (last !== null) expect(Math.abs(level - last)).toBeLessThan(0.9);
      last = level;
    });
  });

  it('goes along with somebody who runs', () => {
    const parting = new Parting();
    const eye: [number, number, number] = [0, -14.4, 0];
    const company: Company = { eye, along: [5, 0], bed: flat(16), over: false };
    parting.begin({ ...company, along: [0, 0] });
    while (!parting.open) parting.update(0.05, { ...company, along: [0, 0] });
    for (let at = 0; at < 60; at += 0.05) {
      eye[0] += 5 * 0.05;
      parting.update(0.05, company);
      expect(parting.well.holds(eye)).toBe(true);
    }
  });

  it('gives up without a trace when they leave during the signs, and shuts when they leave later', () => {
    const { parting, company } = run(16, 5);
    parting.update(0.05, { ...company, over: true });
    expect(parting.busy).toBe(false);
    const later = run(16, 60);
    expect(later.parting.open).toBe(true);
    later.parting.update(0.05, { ...later.company, over: true });
    expect(later.parting.mood).toBe('closing');
  });
});

describe('hasRoom', () => {
  it('wants a bed that is deep enough all round, and somebody under water', () => {
    expect(hasRoom([0, -10, 0], flat(15))).toBe(true);
    expect(hasRoom([0, -0.4, 0], flat(15))).toBe(false);
    expect(hasRoom([0, -3, 0], flat(5))).toBe(false);
    expect(hasRoom([0, -40, 0], flat(60))).toBe(false);
    expect(hasRoom([0, -10, 0], () => null)).toBe(false);
  });

  it('keeps off land, cliffs and caves', () => {
    expect(hasRoom([0, -10, 0], (x) => (x > 15 ? 2 : -15))).toBe(false);
    expect(hasRoom([0, -10, 0], (x) => (x > 15 ? -36 : -15))).toBe(false);
    expect(hasRoom([0, -20, 0], flat(15))).toBe(false);
  });
});

describe('PartingTime', () => {
  const wait = (time: PartingTime, seconds: number, fits = true, listens = 0, pace = 2) => {
    for (let at = 0; at < seconds; at += 0.1)
      if (time.update(0.1, [at * pace, -10, 0], fits, listens)) return at;
    return Infinity;
  };

  it('comes the first time after about a minute, and sooner for whoever keeps still', () => {
    expect(wait(new PartingTime(), 200)).toBeCloseTo(FIRST, 0);
    const still = wait(new PartingTime(), 200, true, 0, 0);
    expect(still).toBeGreaterThan(15);
    expect(still).toBeLessThan(28);
    expect(wait(new PartingTime(), 200, false)).toBe(Infinity);
  });

  it('is rare after that, unless somebody shuts their eyes and asks for it', () => {
    const time = new PartingTime();
    time.began();
    expect(wait(time, RESTS - 5, true, ASKS)).toBe(Infinity);
    expect(wait(time, 20, true, ASKS)).toBeLessThan(20);
    time.began();
    expect(wait(time, AGAIN + 60)).toBeCloseTo(AGAIN, -1);
  });
});

describe('HangingDrops', () => {
  it('hang until they are told to fall, and never in the water', () => {
    const { parting } = run(16, 70);
    const drops = new HangingDrops();
    const around = { well: parting.well, wide: parting.wide, time: 0, ring: 0 };
    const step = () => {
      drops.update(0.05, around, [0, 90, 0], flat(16), parting.look);
    };
    for (let i = 0; i < 200; i++) step();
    const { count } = drops;
    expect(count).toBeGreaterThan(20);
    expect(parting.look.hanging).toBe(count);
    drops.fall();
    for (let i = 0; i < 120; i++) step();
    expect(drops.count).toBe(0);
    expect(drops.burst.length).toBeGreaterThanOrEqual(count);
  });
});

describe('Air in the sea', () => {
  it('keeps swimmers out, and leaves alone what stands on the bed', () => {
    const block = { at: [0, -8, 0], half: [20, 8, 20], axes: upright(0), air: true } as const;
    const walls = new Walls();
    walls.update([new Structure([block], false)]);
    expect(walls.holds([3, -8, 3])).toBe(true);
    expect(walls.covers([3, -15, 3], 1, 0.3)).toBe(false);
    expect(footing(walls)(3, 3, -10)).toBe(true);
    const solid = new Walls();
    solid.update([new Structure([{ ...block, air: false }], false)]);
    expect(solid.covers([3, -15, 3], 1, 0.3)).toBe(true);
  });
});

describe('WellVisitor', () => {
  it('goes round it, comes in beside them, and is gone again', () => {
    const { parting, company } = run(16, 60);
    const render = { add: () => undefined, remove: () => undefined } as never;
    const visitor = new WellVisitor(render, { value: 0 });
    const moods = new Set<string>();
    visitor.come(parting.well, 0.4, -16);
    let nearest = Infinity;
    const gap: [number, number, number] = [0, 0, 0];
    for (let at = 0; at < 140 && visitor.about; at += 0.05) {
      visitor.update(0.05, parting.well, company.eye, company.bed, false);
      moods.add(visitor.mood);
      expect(visitor.nose.every(Number.isFinite)).toBe(true);
      expect(visitor.nose[1]).toBeGreaterThan(-16);
      for (const [i, { radius }] of HEADS.entries()) {
        const head = visitor.heads()[i] ?? gap;
        const far = Math.hypot(...head.map((value, k) => value - (company.eye[k] ?? 0)));
        nearest = Math.min(nearest, far - radius);
      }
    }
    expect([...moods]).toEqual(['rounding', 'nosing', 'looking', 'leaving', 'going', 'away']);
    // Near enough to be touched, and never on top of them.
    expect(nearest).toBeGreaterThan(0.4);
    expect(nearest).toBeLessThan(2.2);
  });
});

describe('StandingSea', () => {
  it('reads back what it saved, and starts afresh without it', () => {
    const sea = new StandingSea({} as never, new WellVoice());
    const saved = sea.saveProvider();
    saved.restore({ seen: 2, waited: 31, rings: [[4, 5]] });
    expect(saved.parse(structuredClone(saved.capture()))).toMatchObject({ seen: 2, waited: 31 });
    saved.reset?.();
    expect(sea.time).toMatchObject({ seen: 0, waited: 0 });
    expect(() => saved.parse({ seen: -1, waited: 0, rings: [] })).toThrow();
  });
});
