import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../contracts';
import { LOOM } from './far-bodies';
import { Loom, Lofter, Vesper } from './far-life';
import { flat, type Ground, type Land } from './land';
import { nobody } from './neighbours';
import { Round } from './round';
import { apart } from './sea';

const STEP = 1 / 30;
const FAR: Vec3 = [500, 2, 0];

/** Level ground a metre above the sea, on a calm day. */
const country = (floor: Land['floor'] = () => 1) => ({
  visitor: {
    position: [...FAR] as [number, number, number],
    velocity: [0, 0, 0] as [number, number, number],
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
  wind: [0.3, 0, 0.2] as [number, number, number],
  time: 0,
  pulse: 0,
  still: false,
  overhead: [],
  floor,
  clear: () => true,
  stir: () => undefined,
});
const ground: Ground = { at: [0, 1, 0], radius: 18, count: 3 };

describe('the curtain of the great trench', () => {
  const round = new Round([
    [0, -119, 0],
    [200, -119, 0],
    [200, -119, 200],
    [0, -119, 200],
  ]);

  it('is where the hour says, whoever is there to see it', () => {
    const [one, other] = [new Loom(round, 0), new Loom(round, 0)];
    for (let s = 0; s < 60; s++) one.update(s, s);
    one.update(100, 3);
    other.update(100, 3);
    expect(one.position).toEqual(other.position);
    // It keeps its depth, and points along its course.
    expect(one.position[1]).toBeCloseTo(-119, 1);
    expect(Math.hypot(...one.nose)).toBeLessThan(1.02);
    const before = [...one.position] as Vec3;
    one.update(108, 11);
    const gone = apart(before, one.position);
    expect(gone).toBeGreaterThan(5);
    expect(gone).toBeLessThan(LOOM.long);
  });

  it('draws up its threads on the beat, and lets them down again', () => {
    const loom = new Loom(round, 0.5);
    loom.update(50, 24);
    expect(loom.fold).toBeGreaterThan(0.95);
    loom.update(50, 30);
    expect(loom.fold).toBeLessThan(0.05);
  });
});

describe('the lofter', () => {
  it('keeps to its own ground and off the rock, and comes down to feed', () => {
    const land = country((x) => (x > 9 ? 40 : 1));
    const one = new Lofter(ground, 2);
    let lowest = Infinity;
    for (let s = 0; s < 240; s += STEP) {
      one.update(land, STEP, FAR);
      lowest = Math.min(lowest, one.position[1]);
      expect(flat(one.position, ground.at)).toBeLessThan(ground.radius + 6);
    }
    expect(lowest).toBeGreaterThan(3.6);
    expect(lowest).toBeLessThan(6);
  });

  it('goes up and away from whoever comes too near, and says so once', () => {
    const land = country();
    const one = new Lofter(ground, 0);
    one.update(land, STEP, FAR);
    const eye: Vec3 = [one.position[0] + 2, one.position[1], one.position[2]];
    const high = one.position[1];
    let startled = 0;
    for (let s = 0; s < 8; s += STEP) {
      one.update(land, STEP, eye);
      if (one.startled) startled++;
    }
    expect(startled).toBe(1);
    expect(one.position[1]).toBeGreaterThan(high + 5);
    expect(apart(one.position, eye)).toBeGreaterThan(6);
  });
});

describe('the vesper', () => {
  /** A few seconds of one of them, with somebody standing in the middle of its ground. */
  const after = (index: number, calm: boolean) => {
    const land = country();
    const one = new Vesper(ground, index);
    const eye: Vec3 = [0, 2.6, 0];
    for (let s = 0; s < 20; s += STEP) {
      land.time = s;
      one.update(land, STEP, eye, 0, calm);
      expect(one.position[1]).toBeGreaterThan(1.3);
      expect(flat(one.position, ground.at)).toBeLessThan(ground.radius + 5);
    }
    return { one, off: apart(one.position, eye) };
  };

  it('comes to look at somebody who stands still, but only a few of them do', () => {
    expect(after(0, false).one.visiting).toBe(false);
    const { one, off } = after(0, true);
    expect(one.visiting).toBe(true);
    expect(off).toBeLessThan(3.5);
    const many = Array.from({ length: 18 }, (_, i) => after(i, true).one.visiting);
    expect(many.filter(Boolean)).toHaveLength(4);
  });
});
