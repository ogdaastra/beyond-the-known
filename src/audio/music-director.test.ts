import { expect, it, vi } from 'vitest';
import type { GameServices } from '../contracts';
import type { Music } from './music';
import { MusicDirector, type Situation } from './music-director';

const STEP = 0.25;

function journey() {
  const played: string[] = [];
  const marvels: (string | undefined)[] = [];
  const listeners = new Map<string, (event: never) => void>();
  const state = {
    ...{ quiet: 0, giant: Infinity, watched: false, hunted: 0, place: 'arrival_basin' },
    ...{ stranger: false, friend: false },
  };
  const situation: Situation = {
    ...{ scored: () => false, fromHome: () => 0, threat: () => state.hunted, aboard: () => false },
    watched: () => state.watched,
    hunted: () => state.hunted,
    quiet: () => state.quiet,
    giant: () => state.giant,
    stranger: () => state.stranger,
    friend: () => state.friend,
    marvel: (_strength, name) => marvels.push(name),
  };
  const music = {
    playing: null as string | null,
    play: (mood: string) => (played.push(mood), true),
    stop: vi.fn(),
    brace: vi.fn(),
    hunt: () => false,
    tension: vi.fn(),
    makeRoom: vi.fn(),
  };
  const director = new MusicDirector(music as unknown as Music, situation);
  director.init({
    content: { discovery: () => null },
    bus: {
      on: (name: string, listener: (event: never) => void) => {
        listeners.set(name, listener);
        return vi.fn();
      },
    },
    clock: { paused: false },
    render: { camera: { position: { x: 0, y: -12, z: 0 } } },
    world: {
      sampleWater: () => ({ submerged: true, depth: 12 }),
      regionAt: () => state.place,
      heightAt: () => null,
      presenceAt: () => [{ region: state.place, weight: 1 }],
    },
  } as unknown as GameServices);
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += STEP) director.update(STEP);
  };
  const tell = (name: string, event: object) => listeners.get(name)?.(event as never);
  return { state, played, marvels, run, tell, music };
}

it('answers a giant only when the silence round it is over', () => {
  const { state, played, run, tell } = journey();
  run(60);
  Object.assign(state, { quiet: 0.9, giant: 20 });
  run(8);
  tell('audio:cue', { cue: 'giant_roar' });
  run(8);
  expect(played).toEqual([]);
  Object.assign(state, { quiet: 0.1, giant: 70 });
  run(2);
  expect(played).toEqual(['majesty']);
  // Once is enough for some minutes, however often it speaks.
  tell('audio:cue', { cue: 'giant_roar' });
  run(60);
  expect(played).toEqual(['majesty']);
});

it('opens out in a great place once, and never while something there means harm', () => {
  const { state, played, run } = journey();
  run(60);
  expect(played).toEqual([]);
  Object.assign(state, { place: 'silent_city', watched: true });
  run(20);
  expect(played).toEqual([]);
  state.watched = false;
  run(2);
  expect(played).toEqual(['majesty']);
  run(600);
  expect(played).toEqual(['majesty']);
});

it('plays at home for somebody who stays, once in a visit and not over a tape', () => {
  const { played, run, tell } = journey();
  run(120);
  const home = (inside: boolean) => {
    tell('shelter:changed', { inside, powered: inside });
  };
  home(true);
  run(30);
  expect(played).toEqual([]);
  run(30);
  expect(played).toEqual(['rest']);
  run(300);
  expect(played).toEqual(['rest']);
  home(false);
  run(1200);
  home(true);
  run(40);
  tell('audio:cue', { cue: 'tape_1' });
  run(200);
  expect(played).toEqual(['rest']);
});

it("leaves a home to the player's own songs for as long as they are on", () => {
  const { played, run, tell } = journey();
  run(120);
  tell('shelter:changed', { inside: true, powered: true });
  tell('music:own', { playing: true });
  run(600);
  expect(played).toEqual([]);
  // They are still on when somebody comes back.
  tell('shelter:changed', { inside: false, powered: false });
  run(600);
  tell('shelter:changed', { inside: true, powered: true });
  run(200);
  expect(played).toEqual([]);
});

it('tells of something great as it answers it, and even when there is no music', () => {
  const { state, played, marvels, run, music } = journey();
  run(60);
  Object.assign(state, { place: 'silent_city', watched: true });
  run(20);
  expect(marvels).toEqual([]);
  music.play = () => false;
  state.watched = false;
  run(2);
  expect(played).toEqual([]);
  expect(marvels[0]).toBe('seen place silent_city');
});

it('has no music for a fright, and that of home beside an old friend', () => {
  const { state, played, run, tell } = journey();
  run(60);
  state.stranger = true;
  tell('audio:cue', { cue: 'giant_roar' });
  run(60);
  expect(played).toEqual([]);
  Object.assign(state, { stranger: false, friend: true });
  run(15);
  expect(played).toEqual([]);
  run(120);
  expect(played).toEqual(['rest']);
  // It takes nothing away from coming home.
  state.friend = false;
  run(100);
  tell('shelter:changed', { inside: true, powered: true });
  run(120);
  expect(played).toEqual(['rest', 'rest']);
});
