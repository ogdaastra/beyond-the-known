import { expect, it } from 'vitest';
import type { GameServices, Vec3 } from '../contracts';
import { TypedEventBus } from '../core';
import { DAY, Sky, weatherAt } from './sky';
import { gustAt, STILL_WATER, tossAt } from './wind';

/** Every storm of the first days, from the second in which it can first be seen. */
function storms() {
  const found: { seen: number; here: number }[] = [];
  let seen: number | null = null;
  for (let s = 0; s < 6 * DAY; s++) {
    const { far, weather } = weatherAt(s);
    if (far !== null) seen ??= s;
    else if (seen !== null) {
      if (weather === 'storm') found.push({ seen, here: s });
      seen = null;
    }
  }
  return found;
}
const first = (from: number, to: number, when: (now: ReturnType<typeof weatherAt>) => boolean) => {
  for (let s = from; s < to; s++) if (when(weatherAt(s))) return s;
  return Infinity;
};

it('gives every sign of a storm before the storm, in the same order each time', () => {
  const all = storms();
  expect(all.length).toBeGreaterThan(1);
  for (const { seen, here } of all) {
    const end = here + 200;
    // Minutes in which to find a roof.
    expect(here - seen).toBeGreaterThan(200);
    const cloud = first(seen, end, ({ aloft }) => aloft > 0.7);
    const gale = first(seen, end, ({ wind }) => wind > 0.7);
    const rain = first(gale, end, ({ rain }) => rain > 0.3);
    const sea = first(here, end, ({ sea }) => sea > 0.6);
    expect(gale - cloud, 'cloud races before the wind is down here').toBeGreaterThan(20);
    expect(rain - gale, 'the gust is ahead of the rain').toBeGreaterThan(5);
    expect(sea, 'the sea is slower than the rain').toBeGreaterThan(rain);
    // It goes quiet before it breaks.
    const hush = Math.min(...Array.from({ length: 50 }, (_, i) => weatherAt(here - 55 + i).wind));
    expect(hush).toBeLessThan(0.3);
  }
});

it('brings the front on ever faster, and then takes it overhead', () => {
  const { seen, here } = storms()[0] ?? { seen: 0, here: 0 };
  const at = (share: number) => weatherAt(seen + share * (here - seen)).front;
  expect(at(0.5)).toBeGreaterThan(at(0.2));
  expect(at(0.95) - at(0.75)).toBeGreaterThan(2 * (at(0.5) - at(0.3)));
  expect(weatherAt(here - 1).over).toBe(0);
  expect(weatherAt(here + 45).over).toBe(1);
});

it('carries cloud with the wind, and never lets it jump', () => {
  const sky = new Sky();
  const bus = new TypedEventBus();
  sky.init({ bus, clock: { paused: false } } as unknown as GameServices);
  const gone = (seconds: number) => {
    const [x, z] = sky.travel;
    for (let t = 0; t < seconds; t += 0.5) sky.update(0.5);
    return Math.hypot(sky.travel[0] - x, sky.travel[1] - z);
  };
  const { here } = storms()[0] ?? { here: 0 };
  sky.pass(60);
  const calm = gone(20);
  sky.pass(here - sky.seconds);
  expect(gone(20)).toBeGreaterThan(5 * calm);
});

it('mutters from afar, later after its light the further off it is', () => {
  const sky = new Sky();
  const bus = new TypedEventBus();
  sky.init({ bus, clock: { paused: false } } as unknown as GameServices);
  const { seen, here } = storms()[0] ?? { seen: 0, here: 0 };
  const heard: { away: number; late: number }[] = [];
  const lights: number[] = [];
  bus.on('weather:thunder', ({ away, from }) => {
    if (away === undefined) return;
    expect(Math.hypot(...(from ?? [0, 0]))).toBeGreaterThan(0.9);
    const lit = lights.findLast((at) => sky.seconds - at > (away * 1000) / 343 - 0.6) ?? 0;
    heard.push({ away, late: sky.seconds - lit });
  });
  sky.pass(seen);
  let lit = false;
  while (sky.seconds < here) {
    sky.update(0.1);
    const now = sky.glow.light > 0;
    if (now && !lit) lights.push(sky.seconds);
    lit = now;
  }
  expect(heard.length).toBeGreaterThan(5);
  for (const { away, late } of heard) expect(Math.abs(late - away / 0.343)).toBeLessThan(1);
  expect(heard.at(-1)?.away).toBeLessThan(2);
});

it('gusts round the steady wind', () => {
  let sum = 0;
  for (let s = 0; s < 1000; s++) {
    expect(gustAt(s)).toBeGreaterThan(0.2);
    expect(gustAt(s)).toBeLessThan(1.35);
    sum += gustAt(s) / 1000;
  }
  expect(sum).toBeCloseTo(0.8, 1);
});

it('throws a swimmer about near the surface, less with every metre, and carries nobody off', () => {
  const out: [number, number, number] = [0, 0, 0];
  const at: Vec3 = [3, 0, 8];
  const strongest = (depth: number, rough = 1) => {
    let most = 0;
    for (let s = 0; s < 60; s += 0.1) {
      tossAt(rough, s, at, [0.6, -0.8], depth, out);
      most = Math.max(most, Math.hypot(...out));
    }
    return most;
  };
  const felt = [0.5, 3, 6, 10, 14].map((depth) => strongest(depth));
  expect(felt[0]).toBeGreaterThan(1.2);
  for (const [i, now] of felt.entries()) if (i) expect(now).toBeLessThan(felt[i - 1] ?? 0);
  expect(felt[4]).toBeLessThan(0.1);
  expect(tossAt(1, 5, at, [0.6, -0.8], STILL_WATER, out)).toBe(false);
  expect(out).toEqual([0, 0, 0]);
  expect(tossAt(0, 5, at, [0.6, -0.8], 1, out)).toBe(false);
  const gone = [0, 0, 0];
  for (let s = 0; s < 5.3 * 37; s += 0.05) {
    tossAt(1, s, at, [0.6, -0.8], 1, out);
    for (const i of [0, 1, 2] as const) gone[i] = (gone[i] ?? 0) + out[i] * 0.05;
  }
  for (const far of gone) expect(Math.abs(far)).toBeLessThan(2.5);
});
