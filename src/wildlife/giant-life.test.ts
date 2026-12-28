import { expect, it } from 'vitest';
import { Walls } from '../core/walls';
import { pause, PACE } from './hoopback';
import { Hoopback } from './hoopback';
import { Overcast } from './overcast';
import { Stoop } from './stoop';
import { Cleftjaw } from './cleftjaw';
import { breath, DAY, SLEEP, Underhill } from './underhill';
import { Round, type Point } from './round';
import { apart, type Sea } from './sea';
import { giantLooks, LINK, REACH } from './giant-bodies';
import { shoved } from './bulk';
import type { Vec3 } from '../contracts';

const BEAT = 12;
const STEP = 1 / 30;

function sea(floor = -40): Sea & { visitor: { position: Point; velocity: Point; near: boolean } } {
  return {
    visitor: {
      ...{ position: [0, -20, 0], velocity: [0, 0, 0], speed: 0, near: true, under: true },
      ...{ craft: false, noise: 0, cover: 0, quiet: 1 },
    },
    around: {
      ...{ hunters: [], giants: [], guards: [], hulls: [], lures: [], alarms: [], whistles: [] },
      ...{ storm: 0, clap: 0, omen: 0, stirred: 0 },
      sees: () => true,
    },
    ...{ lamps: [], dark: 0, night: 0, time: 0, still: false, walls: new Walls() },
    floor: () => floor,
    stir: () => undefined,
    halo: () => undefined,
  };
}
const circle = (r: number, y: number) =>
  new Round(
    Array.from({ length: 24 }, (_, i): Vec3 => {
      const a = (i / 24) * Math.PI * 2;
      return [r * Math.sin(a), y, r * Math.cos(a)];
    }),
  );

it('builds every body small enough for a slow machine, and without a hole in its numbers', () => {
  for (const [habit, { body }] of Object.entries(giantLooks)) {
    const geometry = body();
    const count = (geometry.index?.count ?? 0) / 3;
    expect(count, habit).toBeGreaterThan(4000);
    expect(count, habit).toBeLessThan(22000);
    expect(
      [...(geometry.getAttribute('position').array as Float32Array)].every(Number.isFinite),
    ).toBe(true);
    geometry.dispose();
  }
});

it('walks on, but stands with all six feet down on the beat', () => {
  // Ahead of an even walk by nothing at all, over a whole beat.
  expect(pause(0, BEAT)).toBeCloseTo(0);
  expect(pause(6, BEAT)).toBeCloseTo(pause(6.0001, BEAT), 2);
  const one = new Hoopback(circle(120, -36), 0);
  const water = sea();
  const eye: Vec3 = [0, -20, 120];
  let steps = 0;
  let moved = 0;
  let down = 0;
  const before: Point = [0, 0, 0];
  for (let t = 0; t < 60; t += STEP) {
    for (const k of [0, 1, 2] as const) before[k] = one.position[k];
    const planted = one.feet.map(({ at, step }) => (step === 1 ? ([...at] as Point) : null));
    one.update(water, STEP, t, t % BEAT, BEAT, eye);
    one.feet.forEach(({ at, step }, i) => {
      const was = planted[i];
      // A foot that stands stays where it was put.
      if (t > 1 && was && step === 1) expect(apart(at, was)).toBeLessThan(1e-6);
    });
    steps += one.treads.length;
    const at = t % BEAT;
    if (t > 12 && at < 0.8) {
      moved = Math.max(moved, apart(before, one.position) / STEP);
      down = Math.max(down, one.feet.filter(({ step }) => step < 1).length);
    }
    expect(one.feet.filter(({ step }) => step < 1).length).toBeLessThan(4);
  }
  expect(steps).toBeGreaterThan(40);
  expect(moved).toBeLessThan(0.9);
  expect(down).toBeLessThan(2);
  expect(one.position[1]).toBeGreaterThan(-38);
  // As far as its pace says, however often it stood still.
  expect(PACE * 60).toBeCloseTo(72);
});

it('goes on walking where nobody can see it, for whoever has a hand on the rock', () => {
  const one = new Hoopback(circle(120, -36), 0);
  const nobody: Vec3 = [900, -20, 0];
  const about = sea();
  one.update(about, STEP, 6, 6, BEAT, nobody);
  expect([one.far, one.treads.length]).toEqual([Infinity, 0]);
  expect(one.speed).toBeGreaterThan(PACE);
  one.update(about, STEP, 12, 0, BEAT, nobody);
  expect(one.speed).toBe(0);
});

it('flies its round, turns over in a bloom, and never comes out of the water', () => {
  const round = circle(150, -14);
  const one = new Overcast(round, 0, [[150, -30, 0]]);
  const water = sea(-90);
  let [low, high, over] = [0, -99, 1];
  for (let hour = 0; hour < round.length / 2.6; hour += 0.25) {
    one.update(water, 0.25, hour, [150, -20, 0]);
    if (one.far === Infinity) continue;
    low = Math.min(low, one.position[1]);
    high = Math.max(high, one.position[1]);
    over = Math.min(over, one.top[1]);
    expect(Math.hypot(...one.nose)).toBeCloseTo(1, 1);
  }
  expect(high).toBeLessThan(-10);
  expect(low).toBeLessThan(-25);
  expect(over).toBeLessThan(-0.95);
});

it('goes round somebody first, strikes once if they stay, and is gone after that', () => {
  const water = sea(-300);
  const { visitor } = water;
  visitor.position[1] = -150;
  const one = new Stoop({ at: [20, -150, 0], radius: 14, count: 1 }, 0);
  const moods = new Set<string>();
  let [signs, strikes, warned, first] = [0, 0, 0, 0];
  for (let t = 0; t < 80; t += STEP) {
    one.update(water, STEP, visitor.position);
    const { mood, act } = one.temper;
    moods.add(mood);
    if (act === 'sign') {
      signs++;
      first ||= t;
    }
    if (mood === 'warning') warned += STEP;
    if (act === 'strike') strikes++;
    if (mood === 'warning') expect(apart(one.rover.position, visitor.position)).toBeGreaterThan(4);
    for (let i = 1; i < one.spine.length; i++)
      expect(apart(one.spine[i - 1] ?? [0, 0, 0], one.spine[i] ?? [0, 0, 0])).toBeCloseTo(REACH, 3);
  }
  expect([...moods]).toEqual(['calm', 'wary', 'warning', 'striking', 'spent']);
  expect(signs).toBeGreaterThan(4);
  expect(warned).toBeGreaterThan(9);
  expect(strikes).toBe(1);
  expect(apart(one.rover.position, visitor.position)).toBeGreaterThan(14);
});

it('leaves somebody alone who swims away', () => {
  const water = sea(-300);
  const { visitor } = water;
  visitor.position[1] = -150;
  const one = new Stoop({ at: [20, -150, 0], radius: 14, count: 1 }, 0);
  let strikes = 0;
  for (let t = 0; t < 60; t += STEP) {
    if (one.temper.mood === 'warning' || visitor.velocity[0] < 0) {
      visitor.velocity[0] = -1.8;
      visitor.speed = 1.8;
      visitor.position[0] -= 1.8 * STEP;
    }
    one.update(water, STEP, visitor.position);
    if (one.temper.act === 'strike') strikes++;
  }
  expect(visitor.position[0]).toBeLessThan(-20);
  expect(strikes).toBe(0);
});

it('shows its mouth before it shuts it, and snaps at fish while nobody is there', () => {
  const water = sea(-21);
  const { visitor } = water;
  const one = new Cleftjaw({ at: [2.5, -20.5, 0], radius: 1.5, count: 1 }, 0);
  let [signs, strikes, wide] = [0, 0, 0];
  for (let t = 0; t < 20; t += STEP) {
    one.update(water, STEP, null);
    if (one.temper.act === 'sign') signs++;
    if (one.temper.act === 'strike') strikes++;
    if (one.temper.mood === 'warning') wide = Math.max(wide, one.gape);
  }
  expect(signs).toBeGreaterThan(4);
  expect(wide).toBeGreaterThan(0.6);
  expect(strikes).toBe(1);
  expect(one.out).toBeLessThan(0.05);

  visitor.near = false;
  one.reset();
  let snaps = 0;
  for (let t = 0; t < 40; t += STEP) {
    one.update(water, STEP, [4, -19, 1]);
    if (one.snaps) snaps++;
  }
  expect(snaps).toBeGreaterThan(1);
  expect(snaps).toBeLessThan(6);
});

it('sleeps on the beat, gets up, and lies down where it was', () => {
  expect(breath(0, BEAT)).toBeCloseTo(1);
  expect(breath(11.99, BEAT)).toBeCloseTo(1, 1);
  expect(breath(4, BEAT)).toBeCloseTo(0);
  expect(Underhill.along(SLEEP - 1)).toBe(0);
  expect(Underhill.along(DAY - 0.01)).toBeCloseTo(1);
  const one = new Underhill(circle(50, -30));
  const water = sea();
  const acts: string[] = [];
  for (let hour = SLEEP - 26; hour < DAY + 13; hour += 0.1) {
    one.update(water, 0.1, hour, hour % BEAT, BEAT, [0, -20, 0]);
    if (one.act && acts.at(-1) !== one.act) acts.push(one.act);
    // Faster than this it would not look its size.
    expect(one.speed).toBeLessThan(2.2);
    expect(apart(one.spine[0] ?? [0, 0, 0], one.spine[1] ?? [0, 0, 0])).toBeLessThan(LINK + 0.01);
  }
  expect(acts).toEqual(['out', 'rise', 'settle', 'out']);
});

it('pushes whoever comes too close out of the way, and only them', () => {
  const out: Point = [0, 0, 0];
  const ball = [{ at: [0, 0, 0] as Vec3, girth: 2 }];
  expect(shoved([2.2, 0, 0], ball, [0, 0, 1], 1, out)).toBe(true);
  expect(out[0]).toBeGreaterThan(3);
  expect(shoved([30, 0, 0], ball, [0, 0, 1], 1, out)).toBe(false);
});

it('heaps its bank up on the bed as that slopes, and not under it', () => {
  // Half a metre up for each one along x, and a fifth down for each along z.
  const bed = (x: number, z: number) => -21 + 0.5 * x - 0.2 * z;
  const one = new Cleftjaw({ at: [2, -19.5, 1], radius: 1.5, count: 1 }, 3);
  one.update({ ...sea(), floor: bed }, STEP, null);
  const { rim, lies } = one;
  expect(rim[1]).toBeCloseTo(bed(2, 1));
  expect(Math.hypot(...lies)).toBeCloseTo(1);
  expect(rim[1] + lies[1]).toBeCloseTo(bed(rim[0] + lies[0], rim[2] + lies[2]));
});
