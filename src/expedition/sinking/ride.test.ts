import { describe, expect, it } from 'vitest';
import { CAST, casting, falling, HIGHEST, level, LONGEST, type Leg } from './ride';

const STEP = 1 / 60;
/** Every pose on the way, and what is the most that it does between two of them. */
function through(leg: Leg) {
  const poses = [];
  for (let t = 0; t <= leg.seconds + 1e-6; t += STEP) poses.push({ ...leg.pose(t, level()) });
  return poses;
}

describe('the way down', () => {
  it('begins and ends where the home really stands, for any journey', () => {
    for (let seed = 1; seed < 40; seed++)
      for (const metres of [7, 24, 90, HIGHEST])
        for (const gently of [false, true]) {
          const leg = falling(seed, metres, gently);
          expect(leg.seconds).toBeLessThanOrEqual(LONGEST);
          const start = leg.pose(0, level());
          expect(start.y).toBeCloseTo(metres, 0);
          const end = leg.pose(leg.seconds, level());
          for (const [key, value] of Object.entries(end) as [string, number][])
            // It has just been hit by the bottom, and shakes.
            expect(Math.abs(value), `${key} ${String(seed)}`).toBeLessThan(0.025);
        }
    const cast = casting(3, false);
    for (const value of Object.values(cast.pose(0, level()))) expect(value).toBeCloseTo(0, 6);
  });

  it('never throws anybody about: it moves smoothly and does not turn over', () => {
    for (let seed = 1; seed < 25; seed++)
      for (const leg of [casting(seed, false), casting(seed, true), falling(seed, 120, false)]) {
        const poses = through(leg);
        for (const [i, pose] of poses.entries()) {
          expect(Math.abs(pose.roll)).toBeLessThan(0.24);
          expect(Math.abs(pose.pitch)).toBeLessThan(0.2);
          const next = poses[i + 1];
          if (!next) continue;
          expect(Math.abs(next.y - pose.y)).toBeLessThan(0.55);
          for (const key of ['roll', 'pitch', 'yaw'] as const)
            expect(Math.abs(next[key] - pose[key])).toBeLessThan(0.022);
        }
      }
  });

  it('only ever goes down on the way down, and is black when it changes places', () => {
    const fall = through(falling(5, 120, false));
    for (const [i, pose] of fall.entries())
      if (i) expect(pose.y).toBeLessThan((fall[i - 1]?.y ?? 0) + 0.03);
    const cast = casting(5, false);
    expect(cast.murk(CAST)).toBe(1);
    expect(cast.glow(CAST)).toBe('dead');
    const [down, home] = [falling(5, 60, false), falling(5, 12, true)];
    for (const leg of [down, home]) expect(leg.murk(0)).toBe(1);
    expect(down.glow(0)).toBe('dead');
    expect(down.glow(down.seconds)).toBe('dead');
    expect(home.glow(10)).toBeNull();
  });
});
