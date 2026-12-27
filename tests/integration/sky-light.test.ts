import { Color, Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { SkyService } from '../../src/contracts';
import { SkyLook } from '../../src/rendering/daylight';
import { FIRST, HALF } from '../../src/world/neighbour';
import { DAY, Sky } from '../../src/world/sky';

const at = (seconds: number, over: Partial<SkyService> = {}): SkyService => {
  const sky = new Sky();
  sky.pass(seconds);
  const { sun, pole, turn, phase, daylight, weather, cloud, gloom, mist, rain, wind } = sky;
  return {
    ...{ sun, pole, turn, phase, daylight, weather, cloud, gloom, mist, rain, wind },
    ...{ drift: sky.drift, seconds, front: sky.front, flash: 0 },
    ...{ eclipse: sky.eclipse, neighbour: sky.neighbour },
    outlook: () => sky.outlook(),
    ahead: () => 1,
    pass: () => undefined,
    ...over,
  };
};
const bright = ({ r, g, b }: Color) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

it('leaves the landing exactly as it was composed', () => {
  const look = new SkyLook().read(at(0));
  const close = (colour: Color, day: number, dusk: number) => {
    const want = new Color(day).lerp(new Color(dusk), 0.45);
    expect(colour.r).toBeCloseTo(want.r, 2);
    expect(colour.g).toBeCloseTo(want.g, 2);
    expect(colour.b).toBeCloseTo(want.b, 2);
  };
  close(look.horizon, 0xdfe8dd, 0xdc8779);
  close(look.zenith, 0x396884, 0x393554);
  close(look.sun, 0xffe1b2, 0xffa064);
  expect(look.keyPower).toBeCloseTo(3.7, 2);
  expect(look.fillPower).toBeCloseTo(1.34, 2);
  expect(look.keyDirection.angleTo(new Vector3(0.48, 0.54, -1))).toBeLessThan(0.02);
  expect(look.fog).toBeCloseTo(1.08);
  expect(look.painted).toBe(1);
  expect(look.dark).toBe(0);
  expect(look.low).toBe(0);
});

it('changes the light without a step anywhere in the day', () => {
  const look = new SkyLook().read(at(0));
  const last = { horizon: look.horizon.clone(), key: look.keyPower, fill: look.fillPower };
  const way = look.keyDirection.clone();
  for (let s = 2; s < 2 * DAY; s += 2) {
    look.read(at(s));
    expect(Math.abs(bright(look.horizon) - bright(last.horizon)), String(s)).toBeLessThan(0.04);
    expect(Math.abs(look.keyPower - last.key), String(s)).toBeLessThan(0.25);
    expect(Math.abs(look.fillPower - last.fill), String(s)).toBeLessThan(0.05);
    // The key only moves across the sky while it is out.
    if (look.keyDirection.angleTo(way) > 0.1) expect(look.keyPower, String(s)).toBeLessThan(0.15);
    way.copy(look.keyDirection);
    last.horizon.copy(look.horizon);
    last.key = look.keyPower;
    last.fill = look.fillPower;
  }
});

it('does not brighten again while a storm comes over', () => {
  const look = new SkyLook();
  let darkest = Infinity;
  let last = 1;
  // From two minutes before the first gust until it is fully overhead.
  for (let s = 2100; s < 2320; s += 2) {
    last = bright(look.read(at(s)).horizon);
    expect(last, String(s)).toBeLessThan(darkest * 1.05);
    darkest = Math.min(darkest, last);
  }
  expect(last).toBeLessThan(0.3);
});

it('stays light enough to walk by at night and in a storm', () => {
  const night = new SkyLook().read(at(20.5 * 60));
  expect(night.dark).toBe(1);
  expect(night.fillPower).toBeGreaterThan(0.8);
  expect(bright(night.horizon)).toBeGreaterThan(0.03);
  expect(night.sea).toBeGreaterThanOrEqual(0.3);
  const storm = new SkyLook().read(at(38.5 * 60));
  expect(storm.fillPower).toBeGreaterThan(0.6);
  expect(storm.disc).toBeLessThan(0.05);
  expect(storm.fog).toBeLessThan(3);
});

it('takes the whole light of a day away with the sun, evenly, and leaves enough to walk by', () => {
  const look = new SkyLook().read(at(FIRST - HALF - 20));
  const before = { key: look.keyPower, fill: look.fillPower, sea: look.sea };
  let last = { horizon: bright(look.horizon), zenith: bright(look.zenith), ...before };
  for (let s = FIRST - HALF - 20; s < FIRST + HALF; s += 0.5) {
    look.read(at(s));
    const now = {
      ...{ horizon: bright(look.horizon), zenith: bright(look.zenith) },
      ...{ key: look.keyPower, fill: look.fillPower, sea: look.sea },
    };
    for (const each of ['horizon', 'zenith', 'fill', 'sea'] as const)
      expect(Math.abs(now[each] - last[each]), `${each} at ${String(s - FIRST)}`).toBeLessThan(
        0.03,
      );
    expect(Math.abs(now.key - last.key), `key at ${String(s - FIRST)}`).toBeLessThan(0.12);
    last = now;
  }
  look.read(at(FIRST));
  expect(look.eclipse).toBe(1);
  expect(look.beam).toBe(0);
  expect(look.keyPower).toBeLessThan(before.key * 0.2);
  expect(look.sea).toBeLessThan(before.sea * 0.4);
  expect(look.fillPower).toBeGreaterThan(before.fill * 0.7);
});
