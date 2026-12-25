import { expect, it } from 'vitest';
import type { GameEventMap, GameServices, Presence, Vec3 } from '../contracts';
import { regionId } from '../contracts';
import { TypedEventBus } from '../core';
import { dustWind, localAt, localFlow, localFront, localKinds, siltAt, WAVE } from './climate';
import { Sky, weatherAt, type Outlook } from './sky';

const HOURS = 5 * 3600;

it('comes and goes without a jump, is seen coming, and leaves most of the time fair', () => {
  for (const kind of localKinds) {
    let there = 0,
      last = 0,
      ahead = 0;
    for (let s = 0; s < HOURS; s++) {
      const now = localAt(kind, s);
      expect(now).toBeGreaterThanOrEqual(0);
      expect(now).toBeLessThanOrEqual(1);
      expect(Math.abs(now - last), `${kind} at ${String(s)}`).toBeLessThan(0.03);
      if (now > 0 && last === 0) expect(ahead, `${kind} at ${String(s)}`).toBeGreaterThan(0.9);
      ahead = localFront(kind, s);
      if (now > 0.5) there++;
      last = now;
    }
    expect(there / HOURS).toBeGreaterThan(0.2);
    expect(there / HOURS).toBeLessThan(0.55);
  }
});

it('leaves the dust hanging after the wind has dropped, and in the water for longer still', () => {
  const after = Array.from({ length: 1500 }, (_, i) => 870 + i).filter((s) => s < 1900);
  const ends = (level: (s: number) => number) => after.findLast((s) => level(s) > 0.2) ?? 0;
  const wind = ends(dustWind);
  const air = ends((s) => localAt('dust', s));
  const deep = ends((s) => siltAt(s, 60));
  expect(air).toBeGreaterThan(wind + 30);
  expect(deep).toBeGreaterThan(air + 20);
  // It has not come down there yet when the storm arrives.
  expect(siltAt(920, 60)).toBe(0);
  expect(localAt('dust', 920)).toBeGreaterThan(0.5);
});

it('moves a swimmer to and fro and always back again', () => {
  const at: [number, number, number] = [-74, -14, -404];
  const from: Vec3 = [...at];
  const out: [number, number, number] = [0, 0, 0];
  const dt = 1 / 60;
  let furthest = 0;
  for (let t = 0; t < WAVE * 20; t += dt) {
    expect(localFlow({ swell: 1, breath: 0 }, 900 + t, at, [0.6, 0.8], -at[1], out)).toBe(true);
    for (const i of [0, 1, 2] as const) at[i] += out[i] * dt;
    furthest = Math.max(furthest, Math.hypot(...at.map((v, i) => v - (from[i] ?? 0))));
    // Slower than anybody swims.
    expect(Math.hypot(...out)).toBeLessThan(0.9);
  }
  expect(furthest).toBeGreaterThan(0.5);
  expect(furthest).toBeLessThan(6);
  expect(localFlow({ swell: 0, breath: 0 }, 5, at, [1, 0], 5, out)).toBe(false);
});

function stand(region: string, depth = 0) {
  const bus = new TypedEventBus<GameEventMap>();
  const sky = new Sky();
  sky.init({ bus, clock: { paused: false } } as unknown as GameServices);
  const places: Presence[] = [{ region: regionId(region), weight: 1 }];
  const here: Outlook = { at: [0, -depth, 0], depth, places, still: false };
  sky.where = () => here;
  const heard: string[] = [];
  bus.on('weather:local', ({ kind }) => heard.push(kind));
  const thunder: number[] = [];
  bus.on('weather:thunder', () => thunder.push(sky.seconds));
  return { sky, heard, thunder };
}

it('belongs to one region each, and nobody anywhere else is told of it', () => {
  for (const [region, kind] of [
    ['the_fracture', 'dust'],
    ['drowned_expanse', 'swell'],
    ['the_hollow', 'breath'],
    ['arrival_basin', null],
  ] as const) {
    const { sky, heard } = stand(region);
    let most = { dust: 0, swell: 0, breath: 0 };
    for (let s = 0; s < 1080; s += 0.5) {
      sky.update(0.5);
      const { dust, swell, breath } = sky.local;
      most = {
        dust: Math.max(most.dust, dust),
        swell: Math.max(most.swell, swell),
        breath: Math.max(most.breath, breath),
      };
    }
    for (const each of localKinds)
      if (each === kind) expect(most[each]).toBeGreaterThan(0.7);
      else expect(most[each]).toBe(0);
    expect(heard).toEqual(kind ? [kind] : []);
  }
});

it('lets rain lay the dust', () => {
  const { sky } = stand('the_fracture');
  let both = 0;
  for (let s = 0; s < HOURS; s += 5) {
    sky.seconds = s;
    sky.update(0.01);
    if (weatherAt(s).rain > 0.4) expect(sky.local.dust).toBe(0);
    if (localAt('dust', s) > 0.5 && weatherAt(s).rain > 0.4) both++;
  }
  expect(both).toBeGreaterThan(0);
});

it('brings a slow storm over the deep that is felt from below', () => {
  const { sky, thunder } = stand('drowned_expanse', 12);
  sky.pass(620);
  expect(sky.gloom).toBeGreaterThan(0.6);
  expect(sky.rain).toBeGreaterThan(0.2);
  const reach = [0, 0];
  for (let s = 0; s < 90; s += 0.1) {
    sky.update(0.1);
    const speed = Math.hypot(...sky.local.flow);
    reach[0] = Math.max(reach[0] ?? 0, speed);
  }
  expect(reach[0]).toBeGreaterThan(0.3);
  expect(thunder.length).toBeGreaterThan(1);
});

it('keeps the wind and the sky out of the place under the land, but not its own rain', () => {
  const { sky } = stand('the_hollow');
  sky.sheltered = true;
  sky.pass(100);
  expect(sky.rain).toBe(0);
  sky.pass(400);
  expect(sky.rain).toBeGreaterThan(0.2);
  expect(sky.mist).toBeGreaterThan(0.6);
  expect(sky.wind).toBeLessThan(0.1);
  expect(sky.flash).toBe(0);
});
