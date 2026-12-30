import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../contracts';
import { laneBy, NEAREST, PasserBy, PATIENCE, SILENT, type PasserMood } from './passer-by';

const { hypot, max, min } = Math;
const eye: Vec3 = [0, -4, 0];
const flat = () => -12;

/** Swims it past somebody, and says what became of it. */
function swim(
  heard: (one: PasserBy, time: number) => number,
  { at = () => eye, bed = flat }: { at?: (time: number) => Vec3; bed?: () => number } = {},
) {
  const one = new PasserBy();
  one.comes(at(0), laneBy(at(0), [0, -1], bed), bed);
  const [moods, times]: [PasserMood[], Partial<Record<PasserMood, number>>] = [[], {}];
  let [time, nearest, nose, tail, jump] = [0, Infinity, Infinity, 0, 0];
  let before = one.spine.map((joint) => [...joint]);
  for (; time < 200; time += 1 / 60) {
    one.update(1 / 60, at(time), bed, heard(one, time));
    if (!one.about) break;
    if (moods.at(-1) !== one.mood) {
      moods.push(one.mood);
      times[one.mood] = time;
    }
    const here = at(time);
    one.spine.forEach((joint, i) => {
      const off = hypot(joint[0] - here[0], joint[2] - here[2]);
      if (i === 0) nose = min(nose, off);
      else nearest = min(nearest, off);
      if (time > 0.1) jump = max(jump, hypot(...joint.map((v, k) => v - (before[i]?.[k] ?? 0))));
    });
    before = one.spine.map((joint) => [...joint]);
    const end = one.spine.at(-1);
    if (end) tail = hypot(end[0] - here[0], end[2] - here[2]);
  }
  return { moods, times, time, nearest, nose, tail, jump };
}

describe('the one that goes by', () => {
  it('stops beside somebody who holds their breath, and then moves on', () => {
    const { moods, times, nose, jump, time } = swim(() => 0);
    expect(moods).toEqual(['comes', 'listens', 'turns', 'goes']);
    expect((times.turns ?? 0) - (times.listens ?? 0)).toBeCloseTo(SILENT, 0);
    expect(nose).toBeGreaterThan(6.5);
    // It never jumps, and it does not take for ever.
    expect(jump).toBeLessThan(0.16);
    expect(times.listens).toBeLessThan(18);
    expect(time).toBeLessThan(60);
  });

  it('comes nearer to whoever breathes, and touches nobody', () => {
    const { moods, times, nose, jump } = swim((one, time) =>
      one.mood === 'listens' && time < 32 ? 1 : 0,
    );
    expect(moods).toEqual(['comes', 'listens', 'turns', 'goes']);
    expect(nose).toBeLessThan(NEAREST + 0.8);
    expect(nose).toBeGreaterThan(3.5);
    expect(jump).toBeLessThan(0.16);
    expect(times.turns).toBeGreaterThan(32);
  });

  it('leaves somebody alone in the end who never does', () => {
    const { times } = swim(() => 1);
    expect((times.turns ?? 0) - (times.listens ?? 0)).toBeCloseTo(PATIENCE, 0);
  });

  it('keeps clear of somebody who swims right at it', () => {
    const { nearest, nose, jump } = swim(() => 0.5, {
      at: (time) => [min(20, 0.6 * time), -4, -min(12, 0.4 * time)],
    });
    expect(nose).toBeGreaterThan(3.4);
    expect(nearest).toBeGreaterThan(4);
    expect(jump).toBeLessThan(0.3);
  });

  it('takes deep water, and otherwise comes from behind', () => {
    const open = laneBy(eye, [0, -1], flat);
    expect(Math.sin(open.way)).toBeLessThan(-0.7);
    expect(open.tight).toBe(0);
    const shelf = laneBy(eye, [0, -1], (_, z) => (z > 4 ? -3 : -12));
    expect(shelf.tight).toBeLessThan(0.7);
    expect(Math.abs(Math.sin(shelf.way))).toBeLessThan(0.5);
  });
});
