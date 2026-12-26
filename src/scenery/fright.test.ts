import { expect, it } from 'vitest';
import { Fright, GONE } from './fright';

const STEP = 1 / 30;
const wind = [0.6, 0.8] as const;

/** The lull before a storm, by the clock of the sky. */
function lull(fright: Fright, seconds = 28, each: (t: number) => void = () => undefined): void {
  for (let t = 0; t < seconds; t += STEP) {
    fright.update(STEP, Math.min(1, t / 28), 0, wind);
    each(t);
  }
}

it('leaves a flock to its round for as long as nothing is wrong', () => {
  const fright = new Fright();
  for (let t = 0; t < 60; t += STEP) fright.update(STEP, 0, 1, wind);
  expect(fright).toMatchObject({ panic: 0, away: 0, screams: false });
});

it('screams over its own ground first, and then goes with the wind', () => {
  const fright = new Fright();
  let wild = 0;
  let last = 0;
  lull(fright, 28, () => {
    if (fright.panic > 0.8 && !fright.away) wild += STEP;
    expect(fright.away).toBeGreaterThanOrEqual(last);
    last = fright.away;
  });
  expect(wild).toBeGreaterThan(5);
  expect(fright.screams).toBe(true);
  expect(fright.away).toBeGreaterThan(200);
  expect(fright.way).toEqual(wind);
  lull(fright, 0);
  for (let t = 0; t < 30; t += STEP) fright.update(STEP, 1, 1, [1, 0]);
  expect(fright).toMatchObject({ away: GONE, screams: false });
  // Once they are off they do not turn with the wind.
  expect(fright.way).toEqual(wind);
});

it('comes back when the rain is over, and not before', () => {
  const fright = new Fright();
  lull(fright);
  for (let t = 0; t < 30; t += STEP) fright.update(STEP, 1, 1, wind);
  for (let t = 0; t < 30; t += STEP) fright.update(STEP, 0, 0.5, wind);
  expect(fright.away).toBe(GONE);
  for (let t = 0; t < 90; t += STEP) fright.update(STEP, 0, 0, wind);
  expect(fright).toMatchObject({ away: 0, panic: 0 });
});

it('has nothing in the air for somebody who wakes in a storm', () => {
  const fright = new Fright();
  fright.update(STEP, 1, 1, wind);
  expect(fright).toMatchObject({ away: GONE, screams: false });
});
