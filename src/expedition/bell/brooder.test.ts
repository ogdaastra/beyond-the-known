import { expect, it } from 'vitest';
import { gap } from '../../core/flue';
import { Brooder, DIES, REACH, SURE, TAKES, WARNS, type Deed, type Found } from './brooder';

const dt = 1 / 60;
const quiet = { light: 0, breathes: false, gasp: 0, voice: 0, winch: 0, knock: 0 };
/** Whoever carries on as if nothing were there. */
const plain = { ...quiet, light: 1, breathes: true };

function dive(depth = 500, seed = 1) {
  let state = seed * 7_654_321;
  const brooder = new Brooder(() => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  });
  const at: [number, number, number] = [-576, -depth, 192];
  const deeds: Deed[] = [];
  /** Seconds that pass until `test` says so, with what `how` makes of each of them. */
  const wait = (
    how: Partial<Found> | (() => Partial<Found>),
    test: () => boolean,
    most = 300,
  ): number => {
    let seconds = 0;
    for (; seconds < most && !test(); seconds += dt) {
      brooder.step(dt, { ...quiet, at, ...(typeof how === 'function' ? how() : how) });
      if (brooder.deed) deeds.push(brooder.deed);
    }
    return seconds;
  };
  return { brooder, at, deeds, wait };
}
/** Until she has come for them, with an arm on the glass. */
function met(depth?: number, seed?: number) {
  const all = dive(depth, seed);
  all.wait(plain, () => all.brooder.mood === 'coming');
  all.wait(quiet, () => all.brooder.mood === 'feeling', 30);
  return all;
}

it('leaves alone whoever stays in the upper part, or is not there at all', () => {
  for (const depth of [40, -REACH - 5]) {
    const { brooder, wait } = dive(depth);
    wait(plain, () => brooder.about, 900);
    expect(brooder.about).toBe(false);
  }
  const { brooder, wait } = dive();
  wait({ ...plain, at: null }, () => brooder.about, 900);
  expect(brooder.met).toBe(0);
});

it('is sure to come once to whoever first goes far down, and warns them each time', () => {
  for (let seed = 1; seed < 30; seed++) {
    const { brooder, deeds, wait } = dive(-SURE + 10, seed);
    expect(wait(plain, () => brooder.mood === 'coming')).toBeLessThan(20);
    expect(deeds).toEqual(['stops']);
    // The water stands still long before anything touches the glass.
    const seconds = wait(plain, () => brooder.mood === 'feeling', 60);
    expect(seconds).toBeGreaterThan(WARNS - 0.1);
    expect(brooder.breath).toBeLessThan(0.05);
    // And nobody is taken for what they did before the first arm.
    expect(brooder.sure).toBeLessThan(0.5);
  }
});

it('comes to those who have met her on some dives and not on others', () => {
  let times = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const { brooder, wait } = dive(600, seed);
    brooder.met = 1;
    wait(plain, () => brooder.about, 120);
    times += Number(brooder.about);
  }
  expect(times).toBeGreaterThan(25);
  expect(times).toBeLessThan(55);
});

it('goes away from somebody who sits dark and still and holds their breath', () => {
  for (let seed = 1; seed < 30; seed++) {
    const { brooder, deeds, wait } = met(500, seed);
    // They need to breathe between two arms, and may.
    const seconds = wait(
      () => ({ breathes: brooder.mood !== 'feeling' }),
      () => brooder.mood === 'away',
      120,
    );
    expect(seconds).toBeLessThan(60);
    expect(deeds).not.toContain('takes');
    expect(deeds).toContain('goes');
    expect(brooder.taken).toBe(0);
    // The water rises again, and she leaves them in peace for a good while.
    wait(plain, () => brooder.about, 100);
    expect(brooder.about).toBe(false);
    expect(brooder.breath).toBeGreaterThan(0.95);
  }
});

it('never holds an arm on the glass for longer than anybody can hold their breath', () => {
  for (let seed = 1; seed < 40; seed++) {
    const { brooder, wait } = met(500, seed);
    expect(wait(quiet, () => brooder.mood !== 'feeling', 60)).toBeLessThan(10);
  }
});

it('takes home whoever leaves the lamp on, and gives them time to think of it', () => {
  for (let seed = 1; seed < 20; seed++) {
    const { brooder, deeds, wait } = met(500, seed);
    const seconds = wait({ light: 1 }, () => brooder.holds, 60);
    expect(brooder.holds).toBe(true);
    expect(seconds).toBeGreaterThan(2);
    expect(deeds).toContain('takes');
  }
  // It is not too late once an arm is there.
  const { brooder, wait } = met();
  wait(plain, () => brooder.clock > 1.2);
  wait(quiet, () => brooder.mood === 'away', 90);
  expect(brooder.taken).toBe(0);
});

it('hears a gasp, a voice, the winch and a hand on the glass, each by itself', () => {
  for (const sign of ['gasp', 'voice', 'winch', 'knock'] as const) {
    const { brooder, wait } = met();
    const { sure } = brooder;
    wait({ [sign]: 1 }, () => brooder.clock > 1);
    expect(brooder.sure, sign).toBeGreaterThan(sure);
  }
});

/** Until she has them, and has brought them where she wants them. */
function home(how: Partial<Found> = plain) {
  const all = met();
  const { brooder, at, wait } = all;
  wait(plain, () => brooder.holds, 60);
  const seconds = wait(
    () => {
      at[1] = Math.max(gap[1], at[1] - TAKES * dt);
      at[0] += (gap[0] - at[0]) * dt;
      at[2] += (gap[2] - at[2]) * dt;
      return how;
    },
    () => brooder.mood !== 'taking',
    140,
  );
  return { ...all, seconds };
}

it('lays them in the gap, keeps them a while and lets them go again, whatever they do', () => {
  const { brooder, deeds, wait } = home();
  expect(brooder.mood).toBe('keeping');
  expect(deeds).toContain('lays');
  expect(wait(plain, () => !brooder.holds, 60)).toBeLessThan(40);
  expect(deeds.at(-1)).toBe('loses');
  expect(brooder.taken).toBe(1);
  wait(plain, () => brooder.far === Infinity, 30);
  expect(brooder.far).toBe(Infinity);
});

it('lets go sooner of something that has gone dark and still, on the way down as well', () => {
  const { brooder, deeds, wait } = met();
  wait(plain, () => brooder.holds, 60);
  const seconds = wait(quiet, () => !brooder.holds, 60);
  expect(seconds).toBeGreaterThan(DIES - 1);
  expect(seconds).toBeLessThan(DIES + 3);
  expect(deeds).toContain('loses');
  expect(deeds).not.toContain('lays');
});

it('lets go when it is torn out of her arms, and when it comes up out of her reach', () => {
  const one = met();
  one.wait(plain, () => one.brooder.holds, 60);
  one.brooder.torn();
  expect(one.brooder.mood).toBe('leaving');

  const other = met();
  other.at[1] = -100;
  other.wait(plain, () => other.brooder.mood === 'leaving', 2);
  expect(other.deeds).toContain('goes');
});
