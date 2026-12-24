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

/** Frames on a display that shows one every `beat` seconds, when each takes `cost(scale)` to draw. */
function show(beat: number, cost: (scale: number) => number, windows: number, target = 60) {
  const governor = createResolutionGovernor(target);
  let late = 0;
  let changes = 0;
  for (let i = 0; i < windows * 40; i++) {
    // Whatever misses one beat is shown at the next.
    late += cost(governor.scale);
    const beats = Math.max(1, Math.floor(late / beat + 1e-6));
    late = Math.max(0, late - beats * beat);
    if (governor.feed(beats * beat)) changes++;
  }
  return { scale: governor.scale, changes };
}

it('goes for every frame of a faster display, once some of them were seen to come early', () => {
  const pixels = (scale: number) => 0.004 + 0.0103 * scale ** 2;
  expect(show(1 / 90, pixels, 12).scale).toBeLessThan(1);
  expect(pixels(show(1 / 90, pixels, 12).scale)).toBeLessThan((1 / 90) * 1.12);
});

it('leaves a display that is no faster alone', () => {
  expect(show(1 / 60, () => 0.0143, 200)).toEqual({ scale: 1, changes: 0 });
  // Nor does it ask for more than 90 of one that could show more.
  expect(show(1 / 144, () => 0.0112, 200)).toEqual({ scale: 1, changes: 0 });
});

it('gives the pixels back when it is not the drawing that misses frames', () => {
  expect(show(1 / 90, () => 0.0143, 14).scale).toBe(1);
});
