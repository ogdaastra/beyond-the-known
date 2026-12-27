import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../contracts';
import { laid, PIECE, Swum } from './swum';

const FRAME = 1 / 30;
/** Swims along a way that bends, at two metres a second. */
function swim(swum: Swum, seconds: number, hour = 0, from: Vec3 = [0, -5, 0]): void {
  for (let t = 0; t < seconds; t += FRAME)
    swum.follow(
      FRAME,
      [from[0] + 2 * t, from[1] + Math.sin(t / 9), from[2] + 8 * Math.sin(t / 14)],
      hour,
    );
}
const dryOff = (swum: Swum, hour = 0) => {
  for (let t = 0; t < 21; t += FRAME) swum.follow(FRAME, null, hour);
};

describe('the way of the last dive', () => {
  it('is known once they are out of the water, and gathers after that', () => {
    const swum = new Swum();
    swim(swum, 60);
    expect(swum.last).toHaveLength(0);
    dryOff(swum, 100);
    expect(swum.last).toHaveLength(1);
    expect(swum.grown(150)).toBe(0);
    expect(swum.grown(280)).toBeGreaterThan(0.3);
    expect(swum.grown(500)).toBe(1);
  });

  it('stays through a splash at the shore, and gives way to the next dive', () => {
    const swum = new Swum();
    swim(swum, 60);
    dryOff(swum);
    const { last, turn } = swum;
    swim(swum, 8, 0, [500, 0, 0]);
    dryOff(swum);
    expect(swum.last).toBe(last);
    swim(swum, 60, 0, [500, 0, 0]);
    dryOff(swum);
    expect(swum.turn).toBe(turn + 1);
    expect(swum.last[0]?.[0]).toBe(500);
  });

  it('breaks where nobody swam', () => {
    const swum = new Swum();
    swim(swum, 40);
    swim(swum, 40, 0, [900, -30, 0]);
    dryOff(swum);
    expect(swum.last).toHaveLength(2);
    const way = laid(swum.last);
    for (let i = 0; i < way.length; i += PIECE) {
      const run = [0, 1, 2].map((k) => (way[i + 4 + k] ?? 0) - (way[i + k] ?? 0));
      expect(Math.hypot(...run)).toBeLessThan(2);
    }
  });

  it('comes back from a small save as it was, also in the middle of a dive', () => {
    const swum = new Swum();
    swim(swum, 3000);
    dryOff(swum, 70);
    swim(swum, 45, 0, [-40, -12, 300]);
    const provider = swum.saveProvider();
    const text = JSON.stringify(provider.capture());
    expect(text.length).toBeLessThan(6000);

    const again = new Swum();
    again.saveProvider().restore(provider.parse(JSON.parse(text)));
    expect(again.last).toHaveLength(swum.last.length);
    swum.last.forEach((strand, s) => {
      const back = again.last[s] ?? [];
      expect(back).toHaveLength(strand.length);
      strand.forEach((value, i) => {
        if (i % 4 < 3) expect(Math.abs((back[i] ?? 0) - value)).toBeLessThan(0.11);
      });
    });
    dryOff(again, 90);
    expect(again.last[0]?.[2]).toBe(300);
    expect(again.grown(1000)).toBe(1);
  });

  it('forgets everything in a new game', () => {
    const swum = new Swum();
    swim(swum, 60);
    dryOff(swum);
    swum.saveProvider().reset?.();
    expect(swum.last).toHaveLength(0);
    expect(swum.grown(1e6)).toBe(0);
  });
});
