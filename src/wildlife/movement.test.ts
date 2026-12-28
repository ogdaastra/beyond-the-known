import { describe, expect, it } from 'vitest';
import { Walls } from '../core/walls';
import type { Vec3 } from '../contracts';
import { DrownedLamp, Glider } from './city-life';
import { Walker, type Land } from './land';
import { nobody } from './neighbours';
import { Saltskate } from './saltskate';
import { pose, Rover, Swing, veer, type Sea } from './sea';
import { Skein } from './skein';

const STEP = 1 / 60;

const visitor: Sea['visitor'] = {
  ...{ position: [0, 400, 0], velocity: [0, 0, 0], speed: 0, noise: 0, cover: 0, quiet: 1 },
  ...{ near: false, under: true, craft: false },
};
const sea: Sea = {
  ...{
    visitor,
    around: nobody,
    lamps: [],
    dark: 0,
    night: 0,
    time: 0,
    still: false,
    walls: new Walls(),
  },
  ...{ floor: () => -40, stir: () => undefined, halo: () => undefined },
};

/** How far the right side of something is over its left, for one that is drawn like this. */
function leans(nose: Vec3, roll: number): number {
  const m = new Float32Array(16);
  pose(m, 0, [0, 0, 0], 0, nose[0], nose[1], nose[2], 1, roll);
  return m[1] ?? 0;
}
const heading = ([x, , z]: Vec3) => Math.atan2(x, z);

describe('an animal on foot', () => {
  /** Where a foot is ahead of its hip, as `skinPace` has it: 1 to -1 while it stands. */
  const foot = (beat: number, ground: number) => {
    const t = (((beat / (2 * Math.PI)) % 1) + 1) % 1;
    return t < ground ? 1 - (2 * t) / ground : null;
  };

  it('leaves a foot where it has put it down, at any pace', () => {
    for (const [reach, full, ground] of [
      [0.25, 2.4, 0.36],
      [0.62, 3.4, 0.52],
      [0.15, 0.4, 0.68],
    ] as const)
      for (const share of [0.15, 0.5, 1]) {
        const one = new Walker(-Infinity);
        const pace = share * full;
        const land = { floor: () => 0, clear: () => true };
        let stands: number | null = null;
        let slips = 0;
        for (let t = 0; t < 6; t += STEP) {
          one.walk(land, STEP, [0, 0, 500], pace);
          one.step(STEP, reach, full, ground);
          if (t < 2) continue;
          const pose = foot(one.beat, ground);
          const at = pose === null ? null : one.position[2] + pose * reach * one.gait;
          if (at !== null && stands !== null) slips = Math.max(slips, Math.abs(at - stands));
          stands = at === null ? null : (stands ?? at);
        }
        expect(one.position[2]).toBeGreaterThan(3 * pace);
        expect(slips).toBeLessThan(0.03 * reach);
      }
  });

  it('stands still once it has stopped', () => {
    const one = new Walker(-Infinity);
    const land = { floor: () => 0, clear: () => true };
    for (let t = 0; t < 2; t += STEP) {
      one.walk(land, STEP, [0, 0, 500], 2);
      one.step(STEP, 0.25, 2.4);
    }
    for (let t = 0; t < 2; t += STEP) {
      one.halt(STEP);
      one.step(STEP, 0.25, 2.4);
    }
    const { beat } = one;
    one.step(STEP, 0.25, 2.4);
    expect(one.gait).toBeLessThan(0.01);
    expect(Math.abs(one.beat - beat)).toBeLessThan(0.001);
  });

  it('gathers way into a turn, gets there, and comes out of one that it breaks off', () => {
    const one = new Walker(-Infinity);
    const beside: Vec3 = [50, 0, 0];
    one.face(beside, STEP, 9);
    expect(one.heading).toBeGreaterThan(0);
    expect(one.heading).toBeLessThan(0.05);
    let most = 0;
    for (let t = 0; t < 1; t += STEP) {
      one.face(beside, STEP, 9);
      most = Math.max(most, one.heading);
    }
    expect(one.heading).toBeCloseTo(Math.PI / 2, 2);
    expect(most).toBeLessThan(Math.PI / 2 + 0.01);

    one.place([0, 0, 0], 0);
    for (let i = 0; i < 6; i++) {
      one.face(beside, STEP, 9);
      one.step(STEP, 0.25, 2.4);
    }
    const before = one.heading;
    one.halt(STEP);
    expect(one.heading).toBeGreaterThan(before);
    for (let i = 0; i < 60; i++) one.halt(STEP);
    const still = one.heading;
    one.halt(STEP);
    expect(one.heading - still).toBeLessThan(1e-5);
  });
});

describe('an animal that swims', () => {
  it('gathers way into a turn, bends into it, and is straight again after it', () => {
    const one = new Rover(1);
    const far: Vec3 = [0, -10, 300];
    one.place([0, -10, 0]);
    for (let t = 0; t < 4; t += STEP) one.swim(sea, STEP, far, 3, 2);
    expect(Math.abs(one.bend)).toBeLessThan(0.02);
    let before = heading(one.nose);
    let turned = 0;
    let most = 0;
    for (let t = 0; t < 4; t += STEP) {
      one.swim(sea, STEP, [300, -10, one.position[2]], 3, 2);
      const now = heading(one.nose);
      const by = veer(before, now);
      before = now;
      // Never a jerk: what it turns in one frame is close to what it turned in the last.
      expect(Math.abs(by - turned)).toBeLessThan(0.02);
      turned = by;
      most = Math.max(most, one.bend);
      if (one.bend > 0.15) expect(leans(one.nose, one.roll)).toBeLessThan(0.05);
    }
    expect(most).toBeGreaterThan(0.25);
    expect(one.nose[0]).toBeGreaterThan(0.95);
    expect(Math.abs(one.bend)).toBeLessThan(0.05);
  });

  it('beats harder to set off than it does to keep going, and rests as it pulls up', () => {
    const one = new Rover(1);
    one.place([0, -10, 0]);
    let start = 0;
    for (let t = 0; t < 0.5; t += STEP) {
      one.swim(sea, STEP, [0, -10, 300], 4, 2);
      start = Math.max(start, one.push);
    }
    let keeps = 0;
    for (let t = 0; t < 8; t += STEP) {
      one.swim(sea, STEP, [0, -10, 300], 4, 2);
      if (t > 3) keeps = Math.max(keeps, one.push);
    }
    let rests = 1;
    for (let t = 0; t < 1; t += STEP) {
      one.swim(sea, STEP, one.position, 4, 2);
      rests = Math.min(rests, one.push);
    }
    expect(start).toBeGreaterThan(keeps + 0.15);
    expect(rests).toBeLessThan(0.25);
  });

  it('turns to a new goal without going past it', () => {
    const swing = new Swing();
    let off = 1;
    for (let t = 0; t < 2; t += STEP) {
      off -= swing.step(off, 8, STEP);
      expect(off).toBeGreaterThan(-0.001);
    }
    expect(off).toBeLessThan(0.01);
  });
});

describe('what flies and drifts', () => {
  const land = {
    ...{ floor: () => null, clear: () => true, visitor, around: nobody, lamps: [] },
    ...{ time: 0, dark: 1 },
  };

  it('leans in towards the middle of a turn', () => {
    for (const way of [1, -1]) {
      const column = { at: [0, 0], from: 0, to: 60 } as unknown as Glider['column'];
      const one = new Glider(column, { at: [0, 30, 0], radius: 12, count: 1 }, 0, way);
      for (let t = 0; t < 3; t += STEP) one.update({ ...land, time: t } as unknown as Land, STEP);
      const before = heading(one.nose);
      one.update({ ...land, time: 3 } as unknown as Land, STEP);
      // Turning to its right it has to drop that side, and the other way about.
      expect(Math.sign(veer(before, heading(one.nose)))).toBe(
        -Math.sign(leans(one.nose, one.roll)),
      );
    }
  });

  it('is shot on by each stroke of a bell, and never goes back', () => {
    const one = new DrownedLamp({ at: [0, -20, 0], radius: 10, count: 6 }, 0, true);
    let [x, , z] = [0, 0, 0];
    let [least, most] = [Infinity, 0];
    for (let t = 0; t < 10; t += STEP) {
      one.update({ ...land, time: t } as unknown as Land, STEP);
      const { position: p } = one;
      const speed = Math.hypot(p[0] - x, p[2] - z) / STEP;
      const on = (p[0] - x) * one.nose[0] + (p[2] - z) * one.nose[2];
      [x, z] = [p[0], p[2]];
      if (!t) continue;
      expect(on).toBeGreaterThan(0);
      least = Math.min(least, speed);
      most = Math.max(most, speed);
    }
    expect(most).toBeGreaterThan(2.5 * least);
  });

  it('pushes off over several frames, and not in one', () => {
    const one = new Saltskate([0, 0, 18], -3, 2);
    const at = [...one.position];
    let last = 0;
    let most = 0;
    for (let t = 0; t < 12; t += STEP) {
      one.update({ vents: [], beat: 5 }, STEP, t, [0, 400, 0]);
      const speed =
        Math.hypot(one.position[0] - (at[0] ?? 0), one.position[2] - (at[2] ?? 0)) / STEP;
      for (const k of [0, 1, 2] as const) at[k] = one.position[k];
      expect(Math.abs(speed - last)).toBeLessThan(0.9);
      last = speed;
      most = Math.max(most, speed);
    }
    expect(most).toBeGreaterThan(1.5);
  });

  it('beats faster when it is afraid, without a jump', () => {
    const one = new Skein({ at: [0, 0, 0], radius: 8, count: 24 }, 1);
    const calm = { draught: () => 0 };
    let before = one.beat;
    for (let t = 1000; t < 1004; t += STEP) {
      const me = { position: [...one.body.subarray(0, 3)] as unknown as Vec3, reach: 2.5 };
      one.update(calm, STEP, t, t > 1001 ? [me] : []);
      expect(one.beat - before).toBeLessThan(0.25);
      before = one.beat;
    }
  });
});
