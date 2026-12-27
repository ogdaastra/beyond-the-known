import { Quaternion } from 'three';
import { expect, it } from 'vitest';
import { blank, TURN } from './pose';
import { leanOf, readCrawl, readStroke, readTread } from './strokes';

const DEGREES = 180 / Math.PI;
const ways: [string, [number, number, number]][] = [
  ['down', [0, -1, 0]],
  ['down and ahead', [0, -1, 1]],

  ['down and back', [0, -1, -1]],
  ['down and left', [-1, -1, 0]],
  ['down and right', [1, -1, 0]],
  ['up', [0, 1, 0]],
  ['up and ahead', [0, 1, 1]],
  ['ahead', [0, 0, 1]],
  ['back', [0, 0, -1]],
  ['left', [-1, 0, 0]],
  ['right', [1, 0, 0]],
];

/** Follows a hand through `many` small steps: the most it turns in one, and whether it went round. */
function follow(many: number, read: (at: number, out: ReturnType<typeof blank>) => void) {
  const out = blank();
  const [first, last, now] = [new Quaternion(), new Quaternion(), new Quaternion()];
  let most = 0;
  for (let i = 0; i <= many; i++) {
    read(i / many, out);
    now.fromArray(out, TURN);
    if (!i) first.copy(now);
    else {
      most = Math.max(most, last.angleTo(now) * DEGREES);
      if (last.dot(now) < 0) now.set(-now.x, -now.y, -now.z, -now.w);
    }
    last.copy(now);
  }
  return { most, whole: first.dot(last) };
}

it.each(ways)('never turns a hand right round while they swim %s', (_, way) => {
  const { most, whole } = follow(400, (at, out) => {
    readStroke(at, way, out);
  });
  // A hand that flips over does it from one moment to the next.
  expect(most).toBeLessThan(5);
  // Back where it began, and by the way that it came: after a whole turn this would be -1.
  expect(whole).toBeCloseTo(1, 3);
});

it('does not flip a hand while one way of swimming turns into another', () => {
  for (let turn = 0; turn < 1; turn += 0.05)
    for (const across of [-1, 0, 1]) {
      const { most } = follow(400, (at, out) => {
        const a = at * Math.PI * 2;
        readStroke(turn, [across * 0.5, Math.sin(a), Math.cos(a)], out);
      });
      expect(most).toBeLessThan(12);
    }
});

it('keeps the palms from turning right over on the way down', () => {
  const [tread, down] = [blank(), blank()];
  const [a, b] = [new Quaternion(), new Quaternion()];
  readTread(0, tread);
  a.fromArray(tread, TURN);
  for (let turn = 0; turn < 1; turn += 0.02) {
    readStroke(turn, [0, -1, 0], down);
    expect(a.angleTo(b.fromArray(down, TURN)) * DEGREES).toBeLessThan(155);
  }
});

it('never turns a hand right round in a front crawl', () => {
  const { most, whole } = follow(400, readCrawl);
  expect(most).toBeLessThan(5);
  expect(whole).toBeCloseTo(1, 3);
});

it('rolls them on to the side of the arm that is stretched out ahead', () => {
  const out = blank();
  const ahead: number[] = [];
  for (let turn = 0; turn < 1; turn += 0.01) {
    readCrawl(turn, out);
    ahead.push(-(out[2] ?? 0));
  }
  const farthest = ahead.indexOf(Math.max(...ahead)) / 100;
  expect(leanOf(farthest)).toBeGreaterThan(0.8);
  expect(leanOf(farthest + 0.5)).toBeLessThan(-0.8);
});
