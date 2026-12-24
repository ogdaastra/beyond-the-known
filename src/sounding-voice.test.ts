import { expect, it } from 'vitest';
import type { Vec3 } from './contracts';
import { shares } from './sounding-voice';
import { levels } from './world/sounding/plan';

const at = (y: number): Vec3 => [0, y, -560];

it('gives the whole of a room to somebody in the middle of it', () => {
  for (const { id, foot, roof } of levels) {
    const now = shares(at((foot + roof) / 2));
    expect(now[id], id).toBeCloseTo(1, 5);
  }
});

it('goes over from one room to the next without a step, and always adds up to one', () => {
  let before = shares(at(-330));
  for (let y = -330; y > -770; y -= 1) {
    const now = shares(at(y));
    expect(levels.reduce((sum, { id }) => sum + now[id], 0)).toBeCloseTo(1, 6);
    for (const { id } of levels) expect(Math.abs(now[id] - before[id])).toBeLessThan(0.06);
    before = now;
  }
});
