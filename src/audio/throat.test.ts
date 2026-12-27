import { expect, it } from 'vitest';
import { audioCueId } from '../contracts';
import { recorded } from './recorded';
import { greeting, listenTo, saying, throatOf, type Habit } from './throat';
import { greetingCues, throatCues } from './who-speaks';

const RATE = 48000;
/** A call in several parts, each from when to when, at so many hertz. */
const call = (hertz: number, ...parts: readonly (readonly [number, number])[]) =>
  Float32Array.from({ length: 1.5 * RATE }, (_, i) =>
    parts.some(([a, b]) => i / RATE >= a && i / RATE < b)
      ? 0.5 * Math.sin((2 * Math.PI * hertz * i) / RATE)
      : 0,
  );
const semitones = (a: number, b: number) => Math.abs(12 * Math.log2(a / b));

it.each([
  ['burble_warble', 8],
  ['tagalong_hello', 13],
] as const)('lets nobody mistake one for another: %s', (name, many) => {
  const cue = audioCueId(name);
  const all = Array.from({ length: many }, (_, who) => ({
    ...throatOf(cue, { who }),
    take: greeting(cue, { who }, 3),
  }));
  all.forEach((a, i) => {
    for (const b of all.slice(i + 1)) {
      const apart = [
        semitones(a.pace, b.pace) > 0.9,
        Math.abs(Math.log2(a.ring / b.ring)) > 0.35,
        a.habit !== b.habit,
        a.take !== b.take,
      ];
      expect(apart.filter(Boolean).length).toBeGreaterThanOrEqual(2);
    }
  });
});

it('is one voice in everything that one of them says, every time', () => {
  const [ask, purr, on] = ['burble_ask', 'burble_purr', 'burble_ask_on'].map(audioCueId);
  if (!ask || !purr || !on) throw new Error('No cues');
  const voice = throatOf(ask, { who: 3 });
  expect(throatOf(ask, { who: 3 })).toEqual(voice);
  expect(throatOf(purr, { who: 3 })).toEqual(voice);
  expect(throatOf(on, { who: 3 })).toEqual(voice);
});

it('is deeper the larger they are, and never out of its kind', () => {
  const cue = audioCueId('cleft_roar');
  const paces = [0.1, 0.8, 1, 1.2, 1.6, 9].map((size) => throatOf(cue, { who: 2, size }).pace);
  expect(paces).toEqual(paces.toSorted((a, b) => b - a));
  expect(paces[0]).toBeLessThanOrEqual(1.5);
  expect(paces.at(-1)).toBeGreaterThanOrEqual(0.7);
  // Its feet have no mouth to ring in.
  expect(throatOf(audioCueId('cleft_snap'), { who: 2 }).decibels).toBe(0);
});

it('has a recording for every throat', () => {
  for (const cue of [...throatCues, ...greetingCues]) expect(recorded.has(cue), cue).toBe(true);
});

it('hears where a call begins and ends, and how high it is', () => {
  const { middle, parts } = listenTo(call(900, [0.1, 0.5], [0.7, 1.1]), RATE);
  expect(middle).toBeGreaterThan(850);
  expect(middle).toBeLessThan(950);
  expect(parts).toHaveLength(2);
  expect(parts[0]?.[0]).toBeCloseTo(0.1, 1);
  expect(parts[1]?.[1]).toBeCloseTo(1.1, 1);
  expect(listenTo(new Float32Array(100), RATE)).toEqual({ middle: 0, parts: [] });
});

it.each(['plain', 'catch', 'rises', 'stammers', 'falls'] satisfies Habit[])(
  'says all of it once, whatever its habit: %s',
  (habit) => {
    const heard = listenTo(call(900, [0.1, 0.5], [0.7, 1.1]), RATE);
    const said = saying(habit, heard, 1.5, 1.2);
    expect(said.filter(({ level }) => level === 1)).toHaveLength(1);
    expect(said).toHaveLength({ plain: 1, catch: 2, rises: 2, stammers: 3, falls: 2 }[habit]);
    for (const { at, from, long, level } of said) {
      expect(at).toBeGreaterThanOrEqual(0);
      expect(from + long).toBeLessThanOrEqual(1.5);
      if (level < 1) expect(long).toBeGreaterThan(0.05);
    }
    // A question ends as it was asked.
    if (habit === 'rises' || habit === 'falls')
      expect(saying(habit, heard, 1.5, 1.2, true)).toHaveLength(1);
  },
);
