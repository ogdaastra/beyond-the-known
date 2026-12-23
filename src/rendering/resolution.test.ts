import { expect, it } from 'vitest';
import { createResolutionGovernor } from './resolution';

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
  const governor = createResolutionGovernor(60);
  expect(Math.min(...play(governor, () => 0.004, 30))).toBe(1);
});

it('comes down until a slow machine keeps up, and mostly stays there', () => {
  const governor = createResolutionGovernor(60);
  const cost = (scale: number) => 0.033 * scale * scale;
  play(governor, cost, 6);
  expect(cost(governor.scale)).toBeLessThan(1.12 / 60);
  const later = play(governor, cost, 120);
  const smooth = later.filter((scale) => cost(scale) < 1.12 / 60).length;
  expect(smooth / later.length).toBeGreaterThan(0.9);
});

it('gives the pixels back when they are not what is slow', () => {
  const governor = createResolutionGovernor(60);
  const seen = play(governor, () => 0.03, 60);
  expect(seen.filter((scale) => scale >= 0.77).length / seen.length).toBeGreaterThan(0.6);
});

it('returns to full resolution when the load goes away, and ignores a pause', () => {
  const governor = createResolutionGovernor(60);
  play(governor, (scale) => 0.03 * scale * scale, 5);
  expect(governor.scale).toBeLessThan(1);
  play(governor, () => 0.005, 60);
  expect(governor.scale).toBe(1);
  for (let i = 0; i < 200; i++) governor.feed(5);
  expect(governor.scale).toBe(1);
});
