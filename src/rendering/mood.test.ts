import { describe, expect, it } from 'vitest';
import { moodOf, PLAIN, raysOf, towards, type Scenery } from './mood';

const beach: Scenery = {
  night: 0,
  low: 0,
  mist: 0,
  rain: 0,
  gloom: 0,
  closed: 0,
  lit: false,
  wet: false,
  depth: 0,
  under: 0,
  dazed: 0,
};

describe('the light that suits a place', () => {
  it('is crisp in clear air and soft in mist and rain', () => {
    const clear = moodOf(beach);
    for (const thick of [{ mist: 1 }, { rain: 1 }]) {
      const mood = moodOf({ ...beach, ...thick });
      expect(mood.relief).toBeLessThan(clear.relief);
      expect(mood.glow).toBeGreaterThan(clear.glow);
      expect(mood.depth).toBeLessThan(clear.depth);
    }
  });

  it('lets weaker lights glow the darker it is round them', () => {
    const bright = moodOf(beach);
    for (const dark of [{ night: 1 }, { closed: 1 }, { wet: true, depth: 60 }]) {
      const mood = moodOf({ ...beach, ...dark });
      expect(mood.from).toBeLessThan(bright.from);
      expect(mood.glow).toBeGreaterThan(bright.glow);
    }
  });

  it('is mild in shallow water by day, and changes steadily on the way down', () => {
    const at = (depth: number) => moodOf({ ...beach, wet: true, depth });
    expect(at(2).glow).toBeLessThan(0.25);
    let last = at(0);
    for (let depth = 1; depth < 80; depth++) {
      const next = at(depth);
      expect(next.glow).toBeGreaterThanOrEqual(last.glow);
      expect(next.glow - last.glow).toBeLessThan(0.03);
      last = next;
    }
  });

  it('dazzles whoever comes out of a cave', () => {
    expect(moodOf({ ...beach, dazed: 1 }).glow).toBeGreaterThan(2 * moodOf(beach).glow);
  });

  it('goes from one to the other in between', () => {
    const mood = moodOf(beach);
    expect(towards(PLAIN, mood, 0)).toEqual(PLAIN);
    expect(towards(PLAIN, mood, 1)).toEqual(mood);
    expect(towards(PLAIN, mood, 0.5).relief).toBeCloseTo(mood.relief / 2);
  });
});

describe('the rays of the sun', () => {
  it('only show towards it, and fade before it is far outside the picture', () => {
    expect(raysOf(0, 0, 1, 1)).toBe(1);
    expect(raysOf(0, 0, -1, 1)).toBe(0);
    expect(raysOf(0, 0, 1, 0)).toBe(0);
    expect(raysOf(1.4, 0, 0.8, 1)).toBeGreaterThan(0);
    expect(raysOf(1.4, 0, 0.8, 1)).toBeLessThan(raysOf(1.1, 0, 0.8, 1));
    expect(raysOf(1.8, 0, 0.8, 1)).toBe(0);
  });
});
