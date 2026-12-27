import { expect, it } from 'vitest';
import { BAR, enters, LAST, phrases, type Singer } from '../../src/core/song-notes';
import type { Vec3 } from '../../src/contracts';
import { oneSong } from '../../src/one-song';
import { LASTS } from '../../src/wildlife/song';
import { throat } from '../../src/world/descent/remains';
import { SUNSET } from '../../src/world/sky';
import { stage } from './sea-stage';

const STEP = 1 / 20;
const singers = Object.keys(phrases) as Singer[];

/** The sea with all that sing in it, and an ear in one place. */
async function listen(ear: Vec3, hour: number) {
  const sea = await stage(ear, hour, 60);
  const song = oneSong(sea.living, sea.giants, sea.deep);
  song.init(sea.services);
  const heard: { who: string; time: number; far: number }[] = [];
  const all: string[] = [];
  let from = 0;
  const run = (seconds: number, each: () => void = () => undefined) => {
    for (let i = 0; i < seconds / STEP; i++) {
      sea.step(STEP);
      song.update();
      each();
      for (const { name, at } of sea.heard.slice(from)) {
        all.push(name.replace(/_on$/, ''));
        const [, who] = /^song_(.*?)(_on)?$/.exec(name) ?? [];
        const { x, y, z } = sea.camera.position;
        const far = Math.hypot(at[0] - x, at[1] - y, at[2] - z);
        if (who) heard.push({ who, time: sea.services.clock.elapsed, far });
      }
      from = sea.heard.length;
    }
  };
  return { sea, song, run, heard, all };
}

/** Seconds that a phrase is late, against the last call from below it could belong to. */
const late = (time: number, who: Singer, call: number) => {
  const off = (((time - call - enters(who)) % BAR) + BAR) % BAR;
  return off > BAR / 2 ? off - BAR : off;
};

it('is one song in that place, and all of it is there in time', async () => {
  const { run, heard, all, song } = await listen(throat, SUNSET - 30);
  run(28);
  // In the quiet before it there is only the one below.
  expect(heard.filter(({ who }) => who !== 'deep')).toEqual([]);
  let most = 0;
  run(LASTS + BAR + 4, () => (most = Math.max(most, song.heard)));
  expect(most).toBeGreaterThan(0.95);
  const calls = heard.filter(({ who, far }) => who === 'deep' && far < 70);
  expect(calls).toHaveLength(LAST + 2);
  for (const who of singers) {
    const own = heard.filter((one) => one.who === who);
    expect(own, who).toHaveLength(LAST - phrases[who].joins + 1);
    for (const [i, { time, far }] of own.entries()) {
      const call = calls[phrases[who].joins + i];
      expect(Math.abs(time - (call?.time ?? 0) - enters(who)), who).toBeLessThan(0.11);
      expect(far, who).toBeLessThan(64);
    }
  }
  // None of them has anything else to say.
  expect(all.filter((name) => /^(hoop|over)_call|giant_(far|near)/.test(name))).toEqual([]);
});

it('falls apart elsewhere, and is only animals that call', async () => {
  const { sea, run, heard, song } = await listen([throat[0] + 190, throat[1], throat[2]], SUNSET);
  run(LASTS + BAR);
  expect(song.heard).toBe(0);
  expect(heard.filter(({ who }) => who === 'deep')).toEqual([]);
  const { deep } = sea;
  const below = Math.hypot(
    ...sea.camera.position.toArray().map((at, k) => at - (deep.great?.throat[k] ?? 0)),
  );
  const off = heard.map(({ time, who }) => late(time, who as Singer, below / 1480));
  expect(off.length).toBeGreaterThan(3);
  expect(Math.max(...off) - Math.min(...off)).toBeGreaterThan(0.12);
  // As loud as they are far off, and no louder.
  expect(Math.min(...heard.map(({ far }) => far))).toBeGreaterThan(70);
});

it('is heard as single voices for the rest of the day', async () => {
  const walker = (await listen(throat, 300)).sea;
  walker.step(STEP);
  const [one] = walker.giants.hoopbacks;
  if (!one) throw new Error('Nobody walks there');
  const [x, y, z] = one.whereabouts;
  const { run, heard, song } = await listen([x + 130, y + 5, z], 300);
  run(400);
  expect(song.heard).toBe(0);
  const own = heard.filter(({ who }) => who === 'hoop_1');
  expect(own.length).toBeGreaterThanOrEqual(1);
  expect(own.length).toBeLessThanOrEqual(2);
});
