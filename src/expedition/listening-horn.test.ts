import { describe, expect, it } from 'vitest';
import { drumTurn, hornSolids, kick } from './listening-horn';
import { clearHull, craftOrigin } from './survey-craft';

const at = (x: number, y: number, z: number) =>
  [craftOrigin[0] + x, craftOrigin[1] + y, craftOrigin[2] + z] as const;

describe('listening horn', () => {
  it('leaves the way in open between the petals', () => {
    for (const points of hornSolids())
      for (let i = 0; i < points.length; i += 3) {
        const [x = 0, y = 0, z = 0] = points.slice(i, i + 3);
        if (x < -3.3 && Math.abs(z) < 1.3) expect(y).toBeGreaterThan(2.9);
      }
  });

  it('writes one mark for every beat, in the same places on each turn of the drum', () => {
    expect(kick(3.015)).toBeCloseTo(kick(0.015), 9);
    expect(Math.abs(kick(0.015))).toBeGreaterThan(0.005);
    expect(kick(0.5)).toBe(0);
    expect(drumTurn(7)).toBeCloseTo(drumTurn(2), 9);
  });

  it('moves somebody from an older save out of its walls, and nobody else', () => {
    expect(clearHull(at(-1.5, 0.3, 0))).toBeNull();
    expect(clearHull(at(-4.2, 0, 0))).toBeNull();
    expect(clearHull(at(-6, 0, 0))).toBeNull();
    for (const inside of [at(-4.4, 0, 2.6), at(4.6, 0, 0), at(2, 0, 0)]) {
      const clear = clearHull(inside);
      expect(clear).not.toBeNull();
      if (clear) expect(clearHull(clear)).toBeNull();
    }
  });
});
