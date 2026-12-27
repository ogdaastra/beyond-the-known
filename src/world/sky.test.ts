import { expect, it, vi } from 'vitest';
import type { GameEventMap, GameServices } from '../contracts';
import { TypedEventBus } from '../core';
import { DAY, daylightAt, phaseAt, Sky, SKY_POLE, sunAt, weatherAt } from './sky';

function start() {
  const bus = new TypedEventBus<GameEventMap>();
  const clock = { paused: false };
  const sky = new Sky();
  sky.init({ bus, clock } as unknown as GameServices);
  const heard: string[] = [];
  bus.on('sky:phase-changed', ({ phase, slept }) => heard.push(slept ? `${phase}, asleep` : phase));
  bus.on('weather:changed', ({ weather, stage }) => heard.push(`${weather} ${stage}`));
  const run = (seconds: number, step = 0.5) => {
    for (let t = 0; t < seconds; t += step) sky.update(step);
  };
  return { bus, clock, sky, heard, run };
}

it('lands in the light the coast was composed in', () => {
  const [x, y, z] = sunAt(0);
  expect(x / -z).toBeCloseTo(0.48, 3);
  expect(y).toBeCloseTo(0.184, 3);
  expect(phaseAt(0)).toBe('day');
  expect(weatherAt(0)).toMatchObject({ weather: 'clear', front: 0, rain: 0, gloom: 0 });
  // Coming up, not going down.
  expect(sunAt(20)[1]).toBeGreaterThan(y);
});

it('turns once a day about one pole, and spends about a third of it in the dark', () => {
  const seen = { dawn: 0, day: 0, dusk: 0, night: 0 };
  for (let s = 0; s < DAY; s += 5) {
    const sun = sunAt(s);
    expect(Math.hypot(...sun)).toBeCloseTo(1, 6);
    // The same distance from the pole at every hour.
    expect(sun[0] * SKY_POLE[0] + sun[1] * SKY_POLE[1] + sun[2] * SKY_POLE[2]).toBeCloseTo(
      0.337,
      2,
    );
    seen[phaseAt(s)] += 5 / DAY;
  }
  expect(seen.night).toBeGreaterThan(0.18);
  expect(seen.night).toBeLessThan(0.34);
  expect(seen.dawn).toBeCloseTo(seen.dusk, 1);
  expect(sunAt(DAY)[1]).toBeCloseTo(sunAt(0)[1], 6);
});

it('never lets a level jump, and always lets rain be seen coming', () => {
  let last = weatherAt(0);
  let warned = 0;
  const kinds = new Set<string>();
  for (let s = 0.5; s < 3 * DAY; s += 0.5) {
    const now = weatherAt(s);
    kinds.add(now.weather);
    for (const key of ['cloud', 'gloom', 'mist', 'rain', 'wind', 'front'] as const) {
      expect(now[key], `${key} at ${String(s)}`).toBeGreaterThanOrEqual(0);
      expect(now[key]).toBeLessThanOrEqual(1);
      expect(Math.abs(now[key] - last[key]), `${key} at ${String(s)}`).toBeLessThan(0.04);
    }
    warned = now.front > 0.05 ? warned + 0.5 : 0;
    if (now.weather !== last.weather && (now.weather === 'rain' || now.weather === 'storm'))
      expect(Math.max(warned, last.weather === 'overcast' ? 60 : 0)).toBeGreaterThan(55);
    last = now;
  }
  expect([...kinds].sort()).toEqual(['clear', 'mist', 'overcast', 'rain', 'storm']);
});

it('keeps the first journey dry and light, and the first night clear', () => {
  for (let s = 0; s < 9 * 60; s += 10) {
    expect(weatherAt(s).rain).toBe(0);
    expect(daylightAt(s)).toBeGreaterThan(0.5);
  }
  let clear = 0;
  for (let s = 0; s < DAY; s += 10)
    if (phaseAt(s) === 'night' && weatherAt(s).cloud < 0.3) clear += 10;
  expect(clear).toBeGreaterThan(240);
});

it('gives no light at night and less of it under cloud', () => {
  const night = Array.from({ length: DAY }, (_, s) => s).filter((s) => phaseAt(s) === 'night');
  for (const s of night) expect(daylightAt(s)).toBe(0);
  const clear = { cloud: 0.16, gloom: 0, mist: 0, rain: 0, wind: 0 };
  const storm = { cloud: 1, gloom: 1, mist: 0, rain: 1, wind: 1 };
  expect(daylightAt(300, clear)).toBeGreaterThan(0.9);
  expect(daylightAt(300, storm)).toBeLessThan(0.3);
});

it('says what is coming once, and stops with the clock', () => {
  const { bus, clock, sky, heard, run } = start();
  const words = vi.fn();
  bus.on('ui:notification', ({ text }) => {
    words(text);
  });
  run(9.4 * 60);
  expect(heard).toEqual(['rain approaching']);
  expect(words).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/^Rain is coming from the /));
  run(60);
  expect(heard).toEqual(['rain approaching', 'rain arrived']);
  clock.paused = true;
  const { seconds } = sky;
  run(600);
  expect(sky.seconds).toBe(seconds);
});

it('rolls thunder after the flash, never two flashes close together', () => {
  const { bus, sky, run } = start();
  sky.pass(38 * 60);
  expect(sky.weather).toBe('storm');
  const thunder: number[] = [];
  bus.on('weather:thunder', () => thunder.push(sky.seconds));
  const flashes: number[] = [];
  let lit = false;
  for (let i = 0; i < 1800; i++) {
    run(0.1, 0.1);
    if (sky.flash > 0.05 && !lit) flashes.push(sky.seconds);
    lit = sky.flash > 0.05;
  }
  expect(flashes.length).toBeGreaterThan(3);
  for (const [i, at] of flashes.entries())
    if (i) expect(at - (flashes[i - 1] ?? 0)).toBeGreaterThan(8);
  expect(thunder.length).toBeGreaterThanOrEqual(flashes.length - 1);
  expect((thunder[0] ?? 0) - (flashes[0] ?? 0)).toBeGreaterThan(1);
});

it('lets a sleeper wake to first light, or to clear weather', () => {
  const { sky, heard } = start();
  expect(sky.outlook()).toEqual({ seconds: 300, until: 'rested' });
  sky.pass(20 * 60);
  expect(sky.phase).toBe('night');
  const night = sky.outlook();
  expect(night.until).toBe('light');
  expect(sky.ahead(night.seconds)).toBeLessThan(0.1);
  heard.length = 0;
  sky.pass(night.seconds);
  expect(sky.phase).toBe('dawn');
  expect(sky.sun[1]).toBeGreaterThan(0.04);
  expect(heard).toContain('dawn, asleep');

  sky.pass(38 * 60 - sky.seconds);
  const storm = sky.outlook();
  expect(storm.until).toBe('calm');
  sky.pass(storm.seconds);
  expect(sky.weather).toBe('clear');
  expect(sky.rain).toBeLessThan(0.01);
});

it('keeps its place in a save, and starts older saves at the landing', () => {
  const { sky } = start();
  sky.pass(1234.5);
  const provider = sky.saveProvider();
  const saved = provider.capture();
  const other = start().sky;
  other.saveProvider().restore(provider.parse(JSON.parse(JSON.stringify(saved))));
  expect(other.seconds).toBe(1234.5);
  expect(other.phase).toBe(sky.phase);
  other.saveProvider().reset?.();
  expect(other.seconds).toBe(0);
  expect(() => provider.parse({ seconds: -1 })).toThrow();
});

it('warns whatever flies in the lull, before the first gust and only of a storm', () => {
  // Seconds before the storm breaks, half an hour and more into the journey.
  const breaks = 37 * 60;
  const omen = (before: number) => weatherAt(breaks - before).omen;
  expect(omen(60)).toBe(0);
  expect(omen(40)).toBeGreaterThan(0.2);
  expect(omen(19)).toBe(1);
  // It is said while the air holds its breath, not when the wind is already here.
  expect(weatherAt(breaks - 40).wind).toBeLessThan(0.15);
  expect(weatherAt(breaks + 60)).toMatchObject({ weather: 'storm', omen: 1 });
  expect(omen(-6 * 60)).toBe(0);
  // The first shower comes in the first afternoon, and nobody screams at it.
  for (let t = 0; t < 15 * 60; t += 5) expect(weatherAt(t).omen).toBe(0);
});

it('leaves food in the water for some minutes after a storm, and after nothing else', () => {
  const over = 42.5 * 60;
  const stirred = (after: number) => weatherAt(over + after).stirred;
  expect(stirred(-1)).toBe(0);
  expect(stirred(20)).toBe(0);
  expect(stirred(180)).toBe(1);
  // It is gone before the next weather.
  expect(stirred(420)).toBe(0);
  for (let t = 0; t < 37 * 60; t += 5) expect(weatherAt(t).stirred).toBe(0);
});
