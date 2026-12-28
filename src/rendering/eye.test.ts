import { describe, expect, it } from 'vitest';
import { closedAt, createEye, type Feeling, type Surroundings } from './eye';
import { FADES, lasts, sears, tender } from './retina';

const calm: Feeling = { fear: 0, bright: false, still: false };
const water: Surroundings = { day: 1, night: 0, open: 1, depth: 6, under: 0, lit: false };
const cave: Surroundings = { ...water, open: 0.02 };
const wait = (
  eye: ReturnType<typeof createEye>,
  seconds: number,
  round: Surroundings,
  feeling = calm,
) => {
  for (let t = 0; t < seconds; t += 0.05) eye.look(0.05, round, feeling);
};

describe('eyes that get used to the light', () => {
  it('find next to nothing in a cave at first, and everything after a while', () => {
    const eye = createEye();
    wait(eye, 1, water);
    expect(eye.seen).toBe(1);
    wait(eye, 0.5, cave);
    expect(eye.seen).toBeLessThan(0.15);
    wait(eye, 11.5, cave);
    expect(eye.seen).toBeGreaterThan(0.9);
  });

  it('find it as dark from the blue of 25 m as from the shallows, but not at night', () => {
    const [deep, late] = [createEye(), createEye()];
    wait(deep, 1, { ...water, day: 0.62, depth: 25 });
    wait(deep, 0.5, { ...cave, day: 0.62, depth: 25 });
    expect(deep.seen).toBeLessThan(0.2);
    wait(late, 1, { ...water, day: 0.03 });
    wait(late, 0.5, { ...cave, day: 0.03 });
    expect(late.seen).toBeGreaterThan(0.95);
  });

  it('are quicker about it when something is after them', () => {
    const [calmly, afraid] = [createEye(), createEye()];
    for (const eye of [calmly, afraid]) wait(eye, 1, water);
    wait(calmly, 3, cave);
    wait(afraid, 3, cave, { ...calm, fear: 1 });
    expect(calmly.seen).toBeLessThan(0.5);
    expect(afraid.seen).toBeGreaterThan(0.9);
  });

  it('are dazzled for a moment on the way out, and no longer', () => {
    const eye = createEye();
    wait(eye, 1, cave);
    const inside = eye.exposure(0);
    wait(eye, 0.2, water);
    expect(eye.dazed).toBeGreaterThan(0.8);
    expect(eye.exposure(0)).toBeGreaterThan(inside);
    wait(eye, 5, water);
    expect(eye.dazed).toBeLessThan(0.05);
    expect(eye.exposure(0)).toBeCloseTo(1, 1);
  });

  it('do neither with reduced motion, and leave more to see with bright nights', () => {
    const [still, bright] = [createEye(), createEye()];
    for (const eye of [still, bright]) wait(eye, 1, water);
    wait(still, 0.3, cave, { ...calm, still: true });
    wait(bright, 0.3, cave, { ...calm, bright: true });
    expect(still.seen).toBe(1);
    expect(bright.seen).toBeGreaterThanOrEqual(0.5);
    wait(still, 9, cave, { ...calm, still: true });
    wait(still, 0.1, water, { ...calm, still: true });
    expect(still.dazed).toBe(0);
  });

  it('start used to wherever they are after a jump', () => {
    const eye = createEye();
    wait(eye, 1, water);
    eye.forget();
    wait(eye, 0.05, cave);
    expect(eye.seen).toBeGreaterThan(0.99);
  });

  it('do not take the shade of a tree for a cave, and lose the colours only in the dark', () => {
    expect(closedAt(0.5)).toBe(0);
    expect(closedAt(0.02)).toBe(1);
    const eye = createEye();
    wait(eye, 1, water);
    expect(eye.rods).toBe(0);
    wait(eye, 20, { ...water, day: 0 });
    expect(eye.rods).toBeGreaterThan(0.9);
    wait(eye, 5, { ...water, day: 0, lit: true });
    expect(eye.rods).toBeLessThan(0.05);
  });
});

describe('what bright light leaves in the eye', () => {
  it('stays longer the stronger it is, and always goes', () => {
    expect(lasts(0)).toBe(0);
    expect(lasts(1)).toBeGreaterThan(2 * lasts(0.1));
    expect(lasts(1)).toBeLessThan(4 * FADES);
  });

  it('comes from the sun by day too, but not from a glance at it', () => {
    expect(sears(0.3)).toBe(0);
    expect(sears(0.9)).toBeGreaterThan(0.3);
    expect(sears(2)).toBe(1);
  });

  it('needs an eye that is used to the dark', () => {
    const eye = createEye();
    wait(eye, 3, { ...water, depth: 0 });
    expect(tender(eye.tuned)).toBe(0);
    // Not on the way in, but soon.
    wait(eye, 1, { ...cave, depth: 4 });
    expect(tender(eye.tuned)).toBe(0);
    wait(eye, 12, { ...cave, depth: 4 });
    expect(tender(eye.tuned)).toBeGreaterThan(0.9);
    wait(eye, 4, { ...cave, depth: 4, lit: true });
    expect(tender(eye.tuned)).toBe(0);
    // The night on open ground is drawn far brighter than it is.
    wait(eye, 12, { ...water, day: 0.33, night: 1, depth: 0 });
    expect(tender(eye.tuned)).toBeGreaterThan(0.9);
    wait(eye, 4, { ...water, day: 0.33, night: 1, depth: 0, lit: true });
    expect(tender(eye.tuned)).toBe(0);
    for (const dark of [
      { ...water, day: 0 },
      { ...water, depth: 140 },
    ]) {
      wait(eye, 15, dark);
      expect(tender(eye.tuned)).toBeGreaterThan(0.9);
    }
  });
});
