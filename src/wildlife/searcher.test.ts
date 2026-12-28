import { expect, it } from 'vitest';
import { Lessons, MOST, PEOPLE } from './lessons';
import type { Point } from './round';
import { apart, type Sea, type Visitor } from './sea';
import { Searcher, type Heard, type Mood, type Watched } from './searcher';

const STEP = 1 / 30;
/** The same row of numbers every time. */
function dice(seed = 7): () => number {
  let n = seed;
  return () => (n = (n * 16807) % 2147483647) / 2147483647;
}

function water({ depth = 90, bed = -300, level = 0, seed = 7 } = {}) {
  const random = dice(seed);
  const lessons = new Lessons(random);
  lessons.level = level;
  const one = new Searcher(lessons, random);
  const eye: Point = [0, -depth, 0];
  const visitor: Visitor = {
    ...{ position: eye, velocity: [0, 0, 0], speed: 0, near: true, under: true, craft: false },
    ...{ noise: 0, cover: 0, quiet: 1, rest: 0 },
  };
  const sea = {
    ...{ visitor, lamps: [], dark: 1, night: 1, time: 0, still: false },
    walls: { gap: (_: unknown, reach: number) => reach },
    floor: () => bed,
  } as unknown as Sea & { dark: number };
  const who = { eye, gaze: [0, 0, 1] as const, breathing: false, hour: 0, short: false };
  const all: Watched & { hour: number; breathing: boolean; short: boolean } = {
    ...who,
    busy: () => false,
  };
  const heard: Heard[] = [];
  const moods: Mood[] = [];
  const tick = (swim: (dt: number) => void = () => undefined) => {
    one.update(sea, STEP, all);
    heard.push(...one.heard.splice(0));
    if (moods.at(-1) !== one.mood) moods.push(one.mood);
    for (const k of [0, 1, 2] as const) eye[k] += one.pull[k] * STEP;
    all.hour += STEP;
    swim(STEP);
  };
  const run = (seconds: number, swim?: (dt: number) => void) => {
    for (let t = 0; t < seconds; t += STEP) tick(swim);
  };
  return { one, lessons, sea, visitor, eye, who: all, heard, moods, tick, run };
}

it('comes on, takes somebody into its mouth and lets them out again', () => {
  const { one, lessons, eye, heard, moods, tick } = water();
  one.begin([0, -90, 8], eye);
  let [bites, inside, near] = [0, 0, Infinity];
  for (let t = 0; t < 60 && !(moods.length > 1 && !one.about); t += STEP) {
    tick();
    if (one.bit) bites++;
    if (one.holding) inside = Math.max(inside, apart(one.middle, eye));
    if (one.mood === 'going' && one.since > 1.2)
      near = Math.min(near, ...one.spine.map((joint) => apart(joint, eye)));
  }
  expect(moods).toEqual([
    ...(['dark', 'ringing', 'silent', 'opening', 'holding', 'spitting'] as const),
    ...(['going', 'away'] as const),
  ]);
  expect(bites).toBe(1);
  // Nobody is left behind by the mouth that they are in, and nobody ends up inside its trunk.
  expect(inside).toBeLessThan(2);
  expect(near).toBeGreaterThan(2.3);
  expect(lessons.times).toBe(1);
  const said = heard.map(({ what }) => what);
  for (const what of ['sag', 'pass', 'ring', 'roar', 'shut', 'inside', 'open', 'far'] as const)
    expect(said).toContain(what);
  // The voices in the ring are other people's, after the first.
  const ring = heard.filter(({ what }) => what === 'ring').map(({ who }) => who);
  expect(new Set(ring).size).toBeGreaterThan(3);
});

it('lets go of whoever swims away in time', () => {
  const { one, eye, moods, run, lessons } = water();
  one.begin([0, -90, 8], eye);
  run(14, (dt) => (eye[2] -= 2.4 * dt));
  expect(moods).toContain('going');
  expect(moods).not.toContain('holding');
  expect(lessons.times).toBe(1);
});

it.each([['craft'], ['short'], ['rock']])('only goes past with %s', (why) => {
  const { one, eye, moods, run, visitor, who } = water({ bed: why === 'rock' ? -95 : -300 });
  if (why === 'craft') visitor.craft = true;
  if (why === 'short') who.short = true;
  one.begin([0, -90, 8], eye);
  run(20);
  expect(moods).toEqual(['going', 'away']);
});

it('is seldom there, and never where or when it cannot be', () => {
  for (const [depth, dark] of [
    [30, 1],
    [70, 0],
  ] as const) {
    const { sea, moods, run } = water({ depth });
    sea.dark = dark;
    run(900);
    expect(moods).toEqual(['away']);
  }
  const { one, lessons, run, tick, who, eye } = water();
  run(160);
  expect(one.about).toBe(false);
  for (let t = 0; t < 400 && !one.about; t += STEP) tick();
  expect(one.mood).toBe('calling');
  expect(one.far).toBeGreaterThan(50);
  one.found(who.hour);
  run(1200);
  // It has met them here, and today.
  expect(one.about).toBe(false);
  expect(lessons.fresh(eye)).toBe(false);
});

it('gives up on somebody who does not come', () => {
  const { one, lessons, eye, run } = water();
  one.begin([0, -90, 60], eye);
  run(210);
  expect(one.about).toBe(false);
  expect(lessons.times).toBe(0);
});

it('gets better at it', () => {
  const live = (level: number, breathing: boolean, speed: number) => {
    const { one, eye, visitor, who, heard, tick } = water({ level });
    Object.assign(visitor, { speed, rest: speed ? 0 : 9 });
    one.begin([0, -90, 30], eye);
    let bubbles = 0;
    for (let t = 0; t < 30; t += STEP) {
      who.breathing = breathing && t % 4 < 1.4;
      tick();
      bubbles += one.bubbles;
    }
    return { bubbles, kicking: one.kicking, calls: heard.length };
  };
  expect(live(0, true, 1)).toMatchObject({ bubbles: 0, kicking: 0 });
  expect(live(0, true, 0).calls).toBe(0);
  expect(live(1, false, 1).bubbles).toBeGreaterThan(0);
  expect(live(2, false, 1).bubbles).toBe(0);
  expect(live(2, true, 0).bubbles).toBeGreaterThan(0);
  expect(live(2, true, 0).calls).toBeGreaterThan(0);
  expect(live(3, true, 0).kicking).toBeLessThan(0.05);
  expect(live(3, true, 1.6).kicking).toBeGreaterThan(0.8);
});

it('keeps what it knows in the save, and starts afresh without one', () => {
  const lessons = new Lessons(dice());
  const people = new Set(Array.from({ length: PEOPLE }, () => lessons.somebody()));
  expect(people.size).toBe(PEOPLE);
  for (let i = 0; i < 20; i++) lessons.met([i * 300, -90, 0], i);
  expect(lessons.level).toBe(MOST);
  const save = lessons.saveProvider();
  const kept = JSON.parse(JSON.stringify(save.capture())) as unknown;
  const next = new Lessons(dice(3));
  next.saveProvider().restore(next.saveProvider().parse(kept));
  expect(next.saveProvider().capture()).toEqual(kept);
  save.reset?.();
  expect(lessons).toMatchObject({ level: 0, times: 0 });
  expect(lessons.fresh([0, -90, 0])).toBe(true);
});
