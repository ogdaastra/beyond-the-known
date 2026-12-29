import { describe, expect, it, vi } from 'vitest';
import type { Vec2, Vec3 } from '../contracts';
import type { Land } from './land';
import { nobody } from './neighbours';
import { NightWalk, Wayfarer } from './passers';

type Weather = { -readonly [K in keyof Land]: Land[K] };
const country = (): Weather => ({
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
  wind: [0, 0, 0],
  time: 0,
  pulse: 0,
  still: false,
  overhead: [],
  floor: () => 2,
  clear: () => true,
  stir: () => undefined,
});
const path: readonly Vec2[] = Array.from({ length: 30 }, (_, n): Vec2 => [n * 0.8, 0]);
const eye: Vec3 = [0, 3, 30];

describe('whoever uses a path that somebody else has made', () => {
  it('goes along it by day, and runs from whoever comes', () => {
    const land = country();
    const one = new Wayfarer();
    let off = 0;
    const live = (seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 30) {
        land.time += 1 / 30;
        one.update(land, 1 / 30, eye, () => path);
        if (one.out) off = Math.max(off, Math.abs(one.walker.position[2]));
      }
    };
    live(131);
    expect(one.out).toBe(true);
    const from = one.walker.position[0];
    live(6);
    expect(one.walker.position[0]).toBeGreaterThan(from + 4);
    expect(off).toBeLessThan(0.4);
    const [x] = one.walker.position;
    land.visitor.position[0] = x + 4;
    live(3);
    expect(Math.hypot(one.walker.position[0] - x - 4, one.walker.position[2])).toBeGreaterThan(9);
  });

  it('stays at home by night and where nobody has made one', () => {
    const land = country();
    const one = new Wayfarer();
    const live = (find: () => readonly Vec2[] | null) => {
      for (let t = 0; t < 300; t += 0.1) one.update(land, 0.1, eye, find);
      return one.out;
    };
    expect(live(() => null)).toBe(false);
    land.dark = 1;
    one.reset();
    expect(live(() => path)).toBe(false);
  });

  it('leaves something behind once in a night at most, and not every night', () => {
    const land = country();
    const one = new NightWalk();
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.2);
    const night = (dark: number) => {
      const found: Vec3[] = [];
      land.dark = dark;
      for (let t = 0; t < 600; t += 0.5)
        one.update(
          land,
          0.5,
          () => path,
          (at) => found.push([...at]),
        );
      return found;
    };
    try {
      expect(night(0)).toHaveLength(0);
      const found = night(1);
      expect(found.length).toBeGreaterThan(40);
      expect(found.length).toBeLessThan(120);
      expect(night(1)).toHaveLength(0);
      night(0);
      random.mockReturnValue(0.9);
      expect(night(1)).toHaveLength(0);
    } finally {
      random.mockRestore();
    }
  });
});
