import { expect, it } from 'vitest';
import type { QualitySettings } from '../contracts';
import { createResolutionGovernor } from './resolution';

type Quality = Pick<QualitySettings, 'preset' | 'targetFps'>;
const LOW = { preset: 'low', targetFps: 60 } as const;
const MEDIUM = { preset: 'medium', targetFps: 60 } as const;
const HIGH = { preset: 'high', targetFps: 60 } as const;

/** Play for a while on a machine whose frames take this long at a given scale. */
function play(
  governor: ReturnType<typeof createResolutionGovernor>,
  cost: (scale: number) => number,
  seconds: number,
) {
  const seen: number[] = [];
  for (let time = 0; time < seconds;) {
    // A display waits for its next refresh.
    const frame = Math.max(1 / 60, cost(governor.scale));
    governor.feed(frame);
    time += frame;
    seen.push(governor.scale);
  }
  return seen;
}

it('leaves a fast machine at full resolution', () => {
  const governor = createResolutionGovernor(LOW);
  expect(Math.min(...play(governor, () => 0.004, 30))).toBe(1);
});

it('comes down until a slow machine keeps up, and mostly stays there', () => {
  const governor = createResolutionGovernor(LOW);
  const cost = (scale: number) => 0.033 * scale * scale;
  play(governor, cost, 6);
  expect(cost(governor.scale)).toBeLessThan(1.12 / 60);
  const later = play(governor, cost, 120);
  const smooth = later.filter((scale) => cost(scale) < 1.12 / 60).length;
  expect(smooth / later.length).toBeGreaterThan(0.9);
});

it('gives the pixels back when they are not what is slow', () => {
  const governor = createResolutionGovernor(LOW);
  const seen = play(governor, () => 0.03, 60);
  expect(seen.filter((scale) => scale >= 0.77).length / seen.length).toBeGreaterThan(0.6);
});

it('returns to full resolution when the load goes away, and ignores a pause', () => {
  const governor = createResolutionGovernor(LOW);
  play(governor, (scale) => 0.03 * scale * scale, 5);
  expect(governor.scale).toBeLessThan(1);
  play(governor, () => 0.005, 60);
  expect(governor.scale).toBe(1);
  for (let i = 0; i < 200; i++) governor.feed(5);
  expect(governor.scale).toBe(1);
});

/** Frames on a display that shows one every `beat` seconds, when each takes `cost(scale)` to draw. */
function show(
  beat: number,
  cost: (scale: number) => number,
  windows: number,
  quality: Quality = LOW,
) {
  const governor = createResolutionGovernor(quality);
  let late = 0;
  let coarsest = 1;
  for (let i = 0; i < windows * 40; i++) {
    // Whatever misses one beat is shown at the next.
    late += cost(governor.scale);
    const beats = Math.max(1, Math.floor(late / beat + 1e-6));
    late = Math.max(0, late - beats * beat);
    governor.feed(beats * beat);
    coarsest = Math.min(coarsest, governor.scale);
  }
  return coarsest;
}

it('leaves nothing out of the best picture, however slow that is', () => {
  // A graphics chip that shows 50 frames a second on a display of 90, and one that shows 22.
  expect(show(1 / 90, (scale) => 0.0143 + 0.0048 * scale ** 2, 200, HIGH)).toBe(1);
  expect(show(1 / 90, (scale) => 0.02 + 0.025 * scale ** 2, 200, HIGH)).toBe(1);
});

it('never draws the middle one so coarsely that small plants are gone from it', () => {
  expect(show(1 / 60, (scale) => 0.05 * scale ** 2, 200, MEDIUM)).toBe(0.77);
  expect(show(1 / 60, (scale) => 0.05 * scale ** 2, 200, LOW)).toBeLessThan(0.77);
});

it('leaves nothing out for the sake of a faster display', () => {
  expect(show(1 / 90, (scale) => 0.004 + 0.0103 * scale ** 2, 200)).toBe(1);
  expect(show(1 / 60, () => 0.0143, 200)).toBe(1);
});

it('goes by the new preset once that is changed', () => {
  const governor = createResolutionGovernor(LOW);
  play(governor, (scale) => 0.05 * scale ** 2, 20);
  expect(governor.scale).toBeLessThan(1);
  governor.setQuality(HIGH);
  play(governor, (scale) => 0.05 * scale ** 2, 20);
  expect(governor.scale).toBe(1);
});
