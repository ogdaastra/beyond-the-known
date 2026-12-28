import { expect, it } from 'vitest';
import { LARGE, Legwork, Warnings, type DriveReading } from './drive-screen';

const fine = { level: 1, low: false };
const gasping = { level: 0.2, low: true };
const shallow: Pick<DriveReading, 'depth' | 'suit' | 'rush'> = {
  depth: 10,
  suit: { rated: 50, crushing: false },
};
const under = { depth: 58, suit: { rated: 50, crushing: true } };

function watched() {
  const warnings = new Warnings();
  const see = (seconds: number, air = fine, health = 1, dive = shallow) => {
    for (let t = 0; t < seconds; t += 1 / 60)
      warnings.update(1 / 60, false, { air, health, ...dive });
    return warnings.list.map(({ kind, box }) => [kind, (box?.[2] ?? 0) > 200 ? 'large' : 'corner']);
  };
  return { warnings, see };
}

it('shows low oxygen large, and then in the corner until there is air again', () => {
  const { warnings, see } = watched();
  expect(see(1)).toEqual([]);
  expect(see(1, gasping)).toEqual([['air', 'large']]);
  expect(see(LARGE, gasping)).toEqual([['air', 'corner']]);
  expect(see(30, gasping)).toEqual([['air', 'corner']]);
  const [x, y, wide] = warnings.list[0]?.box ?? [0, 0, 0];
  expect(x + wide).toBeGreaterThan(460);
  expect(y).toBeLessThan(20);
  expect(see(1)).toEqual([]);
});

it('gives the screen to the most urgent, and to the others after it', () => {
  const { warnings, see } = watched();
  expect(see(1, gasping, 0.4, under)).toEqual([
    ['air', 'large'],
    ['deep', 'corner'],
    ['health', 'corner'],
  ]);
  /** No two of them lie over each other, or over the battery. */
  const apart = () => {
    const boxes = warnings.list.map(({ box }) => box ?? [0, 0, 0, 0]);
    return boxes.every((a, i) =>
      boxes.every(
        (b, j) =>
          i === j ||
          a[0] + a[2] <= b[0] ||
          b[0] + b[2] <= a[0] ||
          a[1] + a[3] <= b[1] ||
          b[1] + b[3] <= a[1],
      ),
    );
  };
  expect(apart()).toBe(true);
  expect(see(LARGE, gasping, 0.4, under).map(([, where]) => where)).toEqual([
    'corner',
    'large',
    'corner',
  ]);
  expect(see(LARGE * 2, gasping, 0.4, under).map(([, where]) => where)).toEqual([
    'corner',
    'corner',
    'corner',
  ]);
  expect(apart()).toBe(true);
  expect(warnings.list.every(({ box }) => (box?.[0] ?? 0) > 185)).toBe(true);
  // Worse, and so once more, while the others stay where they are.
  expect(see(1, gasping, 0.2, under)[2]).toEqual(['health', 'large']);
});

it('keeps too deep until they are clearly back within what the suit can bear', () => {
  const { see } = watched();
  expect(see(1, fine, 1, under)).toEqual([['deep', 'large']]);
  const at = (depth: number) => ({ depth, suit: { rated: 50, crushing: depth > 50.5 } });
  expect(see(LARGE, fine, 1, at(49.5))).toEqual([['deep', 'corner']]);
  expect(see(1, fine, 1, at(48))).toEqual([]);
  expect(see(1, fine, 1, at(50.2))).toEqual([]);
});

it('waits with a warning that nobody could see, and does not flicker about its mark', () => {
  const { warnings, see } = watched();
  for (let i = 0; i < 600; i++) warnings.update(0, false, { air: fine, health: 0.45, ...shallow });
  expect(see(1, fine, 0.45)).toEqual([['health', 'large']]);
  see(LARGE, fine, 0.45);
  expect(see(1, fine, 0.52)).toEqual([['health', 'corner']]);
  expect(see(1, fine, 0.6)).toEqual([]);
});

it('says before anything else that they go up or down too fast', () => {
  const { warnings, see } = watched();
  expect(see(1, gasping, 1, { ...shallow, rush: 'up' })).toEqual([
    ['fast', 'large'],
    ['air', 'corner'],
  ]);
  expect(warnings.list[0]?.level).toBe(1);
  see(0.2, gasping);
  expect(warnings.list[0]).toMatchObject({ kind: 'fast', solved: true, level: 1 });
  expect(see(1, gasping)).toEqual([['air', 'large']]);
});

it('says legwork while they swim, not between two strokes, and never over a warning', () => {
  const legwork = new Legwork();
  const swim = (seconds: number, speed: number, hidden = false, still = false) => {
    for (let t = 0; t < seconds; t += 1 / 60) legwork.update(1 / 60, still, speed, hidden);
    return legwork.light;
  };
  expect(swim(2, 0)).toBe(0);
  expect(swim(1, 2)).toBe(1);
  // A short glide does not make it blink.
  expect(swim(0.5, 0)).toBe(1);
  expect(swim(1.5, 0)).toBe(0);
  swim(1, 2);
  expect(swim(1, 2, true)).toBe(0);
  // With less motion it is there at once, and nothing on it runs.
  const { run } = legwork;
  expect(swim(1, 2, false, true)).toBe(1);
  expect(legwork.run).toBe(run);
});
