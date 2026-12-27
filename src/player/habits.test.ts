import { Quaternion, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { habits, Habits, spanOfHabit, sundown, tossed, type HabitName, type Mood } from './habits';
import { atEase, unpack } from './pose';

const DT = 0.1;
const idle: Mood = {
  ...{ dt: DT, calm: true, swims: false, steers: false, masked: false, warmth: 1, fear: 0 },
  ...{ effort: 0, rain: 0, found: null, bandaged: false, holds: null, sinks: () => false },
};

function spend(who: Habits, seconds: number, how: Partial<Mood> = {}) {
  const done: { readonly name: HabitName; readonly at: number }[] = [];
  for (let at = 0; at < seconds; at += DT) {
    const name = who.update({ ...idle, ...how });
    if (name) done.push({ name, at });
  }
  return done;
}

it('is seldom, and never the same thing twice in a row', () => {
  const done = spend(new Habits(), 1800, { found: 'stone', holds: 'scanner' });
  expect(done[0]?.at).toBeGreaterThan(15);
  expect(done.length).toBeGreaterThan(15);
  expect(new Set(done.map(({ name }) => name)).size).toBeGreaterThan(5);
  for (const [i, { name, at }] of done.entries()) {
    expect(at - (done[i - 1]?.at ?? -99)).toBeGreaterThan(28);
    expect(done.slice(i + 1, i + 5).map((one) => one.name)).not.toContain(name);
  }
  // Orlando finds it unnatural to see them stretch all the time.
  expect(done.filter(({ name }) => name === 'stretch').length).toBeLessThan(6);
});

it('does nothing for somebody who has something to do', () => {
  const who = new Habits();
  let some = 0;
  // They look round every ten seconds.
  for (let i = 0; i < 60; i++) {
    some += spend(who, 10).length;
    who.update({ ...idle, calm: false });
  }
  expect(some).toBe(0);
});

it('fits where they are and how they are', () => {
  const names = (how: Partial<Mood>) =>
    new Set(spend(new Habits(), 3000, how).map(({ name }) => name));
  expect(names({ warmth: 0.2 })).toContain('warm');
  expect(names({ warmth: 0.2, masked: true })).not.toContain('warm');
  expect(names({ rain: 1 })).toContain('rain');
  expect(names({})).not.toContain('rain');
  expect(names({ bandaged: true })).toContain('bandage');
  expect(names({ found: 'thing' })).toContain('keepsake');
  expect(names({ found: 'thing' })).not.toContain('toss');
  expect([...names({ swims: true })]).toEqual(['stream']);
  expect([...names({ steers: true })]).toEqual(['drum']);
  expect(names({ fear: 0.8 }).size).toBe(0);
  // A tool that they do not put away leaves one hand.
  expect(names({ holds: 'tool' })).not.toContain('knuckles');
});

it('follows from what has just happened, soon after it', () => {
  const after = (name: 'shake' | 'belly') => {
    const soon = Array.from({ length: 60 }, (_, seed) => {
      const who = new Habits(seed);
      spend(who, 5, { calm: false });
      who.notice(name);
      return spend(who, 5)[0]?.name;
    });
    return soon.filter((one) => one === name).length / 60;
  };
  // Often, and not always.
  for (const name of ['shake', 'belly'] as const) {
    expect(after(name)).toBeGreaterThan(0.35);
    expect(after(name)).toBeLessThan(1);
  }
  // Whoever has been afraid lays a hand on their chest once it is over, and not before that.
  const scared = Array.from({ length: 40 }, (_, seed) => {
    const who = new Habits(seed);
    expect(spend(who, 20, { fear: 0.9 })).toEqual([]);
    return spend(who, 5, { fear: 0.2 })[0]?.name;
  });
  expect(scared.filter((name) => name === 'chest').length).toBeGreaterThan(15);
});

it('lets them watch a sunset once in an evening', () => {
  const done = spend(new Habits(), 60, { sinks: () => true }).filter(
    ({ name }) => name === 'sundown',
  );
  expect(done).toHaveLength(1);
  expect(done[0]?.at).toBeLessThan(5);
});

it('fits as many fingers between the sun and the sea as there is room for', () => {
  const sea = new Vector3(0.05, -0.03, -1);
  const counted = [0.015, 0.06, 0.095, 0.15, 0.5].map(
    (high) => sundown(new Vector3(0.05, high, -1), sea)?.fingers ?? 0,
  );
  expect(counted[0]).toBeGreaterThan(0);
  expect(counted[3]).toBe(4);
  expect(counted[4]).toBe(0);
  expect(counted.slice(0, 4)).toEqual([...counted.slice(0, 4)].sort());
  expect(sundown(new Vector3(0.05, -0.06, -1), sea)).toBeNull();
});

it('throws a stone up out of the hand and has it back when it closes', () => {
  expect(tossed(0.9)).toBe(0);
  expect(tossed(1.14)).toBeGreaterThan(0.15);
  expect(tossed(1.9)).toBeLessThan(0.35);
  expect(tossed(2.1)).toBe(0);
});

it('is short, and no wrist goes round further than wrists do', () => {
  const stance = {
    ...{ at: new Vector3(), turn: new Quaternion(), curl: new Float64Array(4) },
    ...{ thumb: 0, spread: 0, elbow: 0, straight: 0 },
  };
  const ease = new Quaternion();
  unpack(atEase, -1, stance);
  ease.copy(stance.turn);
  for (const [name, habit] of Object.entries(habits)) {
    expect(spanOfHabit(habit), name).toBeLessThan(6);
    for (const track of [habit.gesture.left, habit.gesture.right])
      for (const { time, pose } of track?.keys ?? []) {
        if (!pose) continue;
        unpack(pose, -1, stance);
        expect(stance.turn.angleTo(ease), `${name} at ${String(time)}`).toBeLessThan(2.8);
      }
  }
});
