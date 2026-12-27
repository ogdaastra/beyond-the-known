import { expect, it } from 'vitest';
import { BAR, enters, LAST, phrases } from '../core/song-notes';
import type { GameServices, Vec3 } from '../contracts';
import { beginning, gathered, LASTS, seems, Song, type Singing } from './song';

const gathering = { place: [0, -100, 0] as Vec3, hour: 1000, day: 1680 };

/** One singer, the one below, and an ear, without the sea round them. */
function alone(ear: Vec3, at: Vec3, hour: number, near = false, elapsed = 0) {
  const heard: { cue: string; time: number }[] = [];
  const clock = { elapsed, paused: false };
  const sky = { seconds: hour };
  const loads: (() => void)[] = [];
  let [busy, notes] = [false, 0];
  const one: Singing = {
    who: 'bus',
    at: () => at,
    holds: () => near,
    busy: (on) => (busy = on),
    note: () => notes++,
  };
  const song = new Song(
    () => [one],
    () => [0, -600, 0],
    gathering,
  );
  song.init({
    ...{
      clock,
      sky,
      render: { camera: { position: { toArray: (to: number[]) => to.splice(0, 3, ...ear) } } },
    },
    bus: {
      on: (_: string, heed: () => void) => {
        loads.push(heed);
        return () => undefined;
      },
      emit: (_: string, { cue }: { cue: string }) => heard.push({ cue, time: clock.elapsed }),
    },
  } as unknown as GameServices);
  return {
    ...{ song, heard, clock, sky },
    load: () => {
      for (const each of loads) each();
    },
    run(seconds: number) {
      for (let i = 0; i < seconds * 20; i++) {
        clock.elapsed += 0.05;
        sky.seconds += 0.05;
        song.update();
      }
    },
    get busy() {
      return busy;
    },
    get notes() {
      return notes;
    },
  };
}
const own = (heard: readonly { cue: string; time: number }[]) =>
  heard.filter(({ cue }) => /song_bus/.test(cue));

it('begins with the first call after the hour, whenever that is asked', () => {
  const start = beginning(500, 1000, gathering);
  expect(start).toBe(Math.ceil(500 / BAR));
  for (let t = 0.05; t < LASTS; t += 0.05)
    expect(beginning(500 + t, 1000 + t, gathering)).toBe(start);
  expect(beginning(500, 990, gathering)).toBeNull();
  expect(beginning(500, 1000 + LASTS + BAR, gathering)).toBeNull();
  // The next day as well.
  expect(beginning(504, 1000 + 1680, gathering)).toBe(42);
});

it('seems as far as it is, and closer only in the place that it is sung to', () => {
  expect(seems(300, 0)).toBeCloseTo(300);
  expect(seems(300, 1)).toBeCloseTo(62);
  expect(seems(20, 1)).toBeCloseTo(20);
  expect(gathered([0, -100, 0], gathering.place)).toBe(1);
  expect(gathered([60, -100, 0], gathering.place)).toBe(0);
});

it('says nothing before somebody who comes closer has been met', () => {
  const met = alone([0, -100, 0], [30, -100, 0], 1000);
  const shy = alone([0, -100, 0], [30, -100, 0], 1000, true);
  met.run(LASTS);
  shy.run(LASTS);
  expect(own(met.heard)).toHaveLength(LAST - phrases.bus.joins + 1);
  expect(met.notes).toBe(own(met.heard).length * phrases.bus.notes.length);
  expect(own(shy.heard)).toEqual([]);
  expect(shy.notes).toBe(0);
});

it('has nothing else to say until it is over', () => {
  const sea = alone([0, -100, 0], [30, -100, 0], 995);
  sea.run(3);
  expect(sea.busy).toBe(false);
  sea.run(30);
  expect(sea.busy).toBe(true);
  sea.run(LASTS);
  expect(sea.busy).toBe(false);
});

it('goes on in time for somebody who loads a save in the middle of it', () => {
  const sea = alone([0, -100, 0], [200, -100, 0], 1000 + 40, false, 480);
  sea.run(6);
  sea.load();
  sea.run(40);
  const first = own(sea.heard)[0];
  // Both came 500 metres to that place, or 200.
  const due = 500 / 1480 + enters('bus');
  const off = ((first?.time ?? 0) - due) % BAR;
  expect(Math.min(off, BAR - off)).toBeLessThan(0.11);
});

it('sings alone every few minutes, wherever that is, and is not heard from far away', () => {
  const near = alone([500, -100, 0], [600, -100, 0], 100);
  const far = alone([2000, -100, 0], [600, -100, 0], 100);
  near.run(560);
  far.run(560);
  expect(own(near.heard).length).toBeGreaterThanOrEqual(2);
  expect(own(near.heard).length).toBeLessThanOrEqual(3);
  expect(far.heard).toEqual([]);
});

it('stands still with the game', () => {
  const sea = alone([0, -100, 0], [30, -100, 0], 1000);
  sea.clock.paused = true;
  sea.run(60);
  expect(sea.heard).toEqual([]);
});
