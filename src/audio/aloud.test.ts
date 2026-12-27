import { expect, it } from 'vitest';
import type { GameServices, Vec3 } from '../contracts';
import { Aloud } from './aloud';

const STEP = 0.1;

function explorer() {
  const heard: string[] = [];
  const stops: number[] = [];
  const state = {
    ...{ aboard: false, masked: false, holding: false, fear: 0, struck: Infinity, food: 1 },
    cooking: [] as Vec3[],
  };
  const listeners = new Map<string, (event: never) => void>();
  const aloud = new Aloud({
    aboard: () => state.aboard,
    masked: () => state.masked,
    holding: () => state.holding,
    nerves: () => state,
    stop: (seconds) => stops.push(seconds),
    cooking: () => state.cooking,
  });
  aloud.init({
    bus: {
      on: (name: string, listener: (event: never) => void) => {
        listeners.set(name, listener);
        return () => undefined;
      },
    },
    clock: { paused: false },
    audio: { play: (cue: string) => (heard.push(cue), null) },
    render: { camera: { position: { toArray: () => [0, 0, 0] } } },
    survival: state,
  } as unknown as GameServices);
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += STEP) aloud.update(STEP);
  };
  const tell = (name: string, event: object) => listeners.get(name)?.(event as never);
  const dive = () => {
    state.masked = true;
    tell('player:medium-changed', { medium: 'water' });
  };
  return { aloud, state, heard, stops, run, tell, dive };
}

it('breathes out in awe once for each great thing, and seldom', () => {
  const { aloud, heard, run } = explorer();
  aloud.marvel(1, 'seen giant');
  expect(heard).toEqual([]);
  run(1);
  expect(heard).toEqual(['awe']);
  aloud.marvel(1, 'seen deep');
  run(400);
  expect(heard).toEqual(['awe']);
  aloud.marvel(1, 'seen giant');
  run(1);
  expect(heard).toEqual(['awe']);
  aloud.marvel(1, 'seen deep');
  run(1);
  // Only the first of them is put into words.
  expect(heard).toEqual(['awe', 'awe_on']);
  // A voice from far away is not worth it again so soon.
  run(400);
  aloud.marvel(1);
  run(1);
  expect(heard).toHaveLength(2);
});

it('forgets to breathe under water, and lets it all out with the next breath', () => {
  const { aloud, heard, stops, run, dive } = explorer();
  dive();
  aloud.marvel(1, 'seen giant');
  run(2);
  expect(stops).toHaveLength(1);
  expect(heard).toEqual([]);
  expect(aloud.breathe(true)).toBe(false);
  expect(heard).toEqual(['awe_mask']);
  aloud.breathe(false);
  aloud.breathe(true);
  expect(heard).toHaveLength(1);
});

it('keeps silent while its breath is held', () => {
  const { aloud, state, heard, stops, run, dive } = explorer();
  dive();
  state.holding = true;
  aloud.marvel(1, 'seen giant');
  state.fear = 0.9;
  run(3);
  state.fear = 0;
  run(20);
  aloud.breathe(true);
  expect([heard, stops]).toEqual([[], []]);
});

it('shakes once a fright is over, and never during it', () => {
  const { aloud, state, heard, run, dive } = explorer();
  state.fear = 0.8;
  state.struck = 1;
  run(20);
  expect(heard).toEqual([]);
  state.fear = 0.1;
  run(20);
  // It roared a moment ago.
  expect(heard).toEqual([]);
  state.struck = 30;
  run(5);
  expect(heard).toEqual(['shaken']);
  run(100);
  dive();
  state.fear = 0.8;
  run(1);
  state.fear = 0;
  run(5);
  expect(heard).toHaveLength(1);
  // The breath in has a sound of its own, and the one out has its bubbles as well.
  expect([aloud.breathe(true), aloud.breathe(false), aloud.breathe(true)]).toEqual([
    ...[false, true, false],
  ]);
  expect(heard).toEqual(['shaken', 'shaken_draw_on', 'shaken_mask_on']);
  expect(aloud.breathe(false)).toBe(false);
});

it('leaves it to the breath let out at home when that is where they fled to', () => {
  const { state, heard, run, tell } = explorer();
  state.fear = 0.9;
  run(2);
  state.fear = 0;
  tell('shelter:changed', { inside: true });
  run(60);
  expect(heard).toEqual([]);
});

it('has a stomach that growls when it is empty, every few minutes', () => {
  const { state, heard, run } = explorer();
  run(600);
  expect(heard).toEqual([]);
  state.food = 0.25;
  state.fear = 0.6;
  run(60);
  expect(heard).toEqual([]);
  state.fear = 0;
  run(2);
  expect(heard).toEqual(['stomach']);
  run(240);
  expect(heard).toHaveLength(1);
  run(1500);
  expect(heard.length).toBeGreaterThan(3);
  expect(heard.length).toBeLessThan(8);
});

it('answers the smell of food once in a visit', () => {
  const { state, heard, run, tell } = explorer();
  state.food = 0.5;
  state.cooking = [[1, 0, 1]];
  run(30);
  expect(heard).toEqual([]);
  tell('shelter:changed', { inside: true });
  run(2);
  expect(heard).toEqual([]);
  run(120);
  expect(heard).toEqual(['stomach_smell']);
  tell('shelter:changed', { inside: false });
  tell('shelter:changed', { inside: true });
  run(10);
  expect(heard).toEqual(['stomach_smell', 'stomach_smell_on']);
});
