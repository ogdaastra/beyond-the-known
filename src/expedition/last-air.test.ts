import { beforeEach, expect, it } from 'vitest';
import type { GameEventMap, GameServices } from '../contracts';
import { TypedEventBus } from '../core';
import { LastAir } from './last-air';

const STEP = 1 / 30;
let bus: TypedEventBus;
let last: LastAir;
let played: string[] = [];
let empty: boolean[] = [];
let worn: number[] = [];
const survival = { condition: 1 };

const dive = (breath: number, phase: GameEventMap['player:dive-changed']['phase']) => {
  bus.emit('player:dive-changed', { depth: phase === 'recovering' ? 0 : 6, breath, phase });
};
/** Seconds that pass, for somebody who has that many from being well to blacking out. */
const wait = (seconds: number, lasts = 45) => {
  for (let went = 0; went < seconds; went += STEP) {
    if (last.out) survival.condition = Math.max(0, survival.condition - STEP / lasts);
    last.update(STEP);
  }
};
const heard = (name: string) => played.filter((cue) => cue.replace(/_on$/, '') === name).length;

beforeEach(() => {
  bus = new TypedEventBus<GameEventMap>();
  survival.condition = 1;
  [played, empty, worn] = [[], [], []];
  last = new LastAir({
    emptied: (out) => empty.push(out),
    heaved: () => undefined,
    winded: (strength) => worn.push(strength),
    gentle: () => false,
  });
  last.init({
    bus,
    clock: { paused: false },
    audio: { play: (cue: string) => played.push(cue) },
    survival,
  } as unknown as GameServices);
});

it('goes from one empty pull to a fight, to nothing but a heart, however long they have', () => {
  for (const lasts of [30, 90]) {
    last.dispose();
    last.init({
      bus,
      clock: { paused: false },
      audio: { play: (cue: string) => played.push(cue) },
      survival,
    } as unknown as GameServices);
    bus.emit('save:loaded', {} as GameEventMap['save:loaded']);
    survival.condition = 1;
    played = [];
    dive(0, 'ascending');
    wait(2, lasts);
    expect(played.map((cue) => cue.replace(/_on$/, ''))).toEqual(['air_empty']);
    wait(0.4 * lasts - 2, lasts);
    const early = heard('air_fight');
    expect(early).toBeGreaterThan(1);
    expect(last.hush).toBeLessThan(0.45);
    wait(0.3 * lasts, lasts);
    expect(heard('air_fight') / 0.7).toBeGreaterThan(early / 0.4);
    wait(0.27 * lasts, lasts);
    expect(last.hush).toBeGreaterThan(0.9);
    expect(last.dim).toBeGreaterThan(0.8);
    expect(last.pulse).toBeGreaterThan(0.95);
    expect(heard('air_gasp')).toBe(0);
    bus.emit('survival:collapsed', { strain: 'air', position: [0, 0, 0] });
  }
});

it('ends in one gasp, and all of it is back at once', () => {
  dive(0, 'ascending');
  dive(0, 'ascending');
  wait(30);
  dive(0.05, 'recovering');
  expect([heard('air_gasp'), last.out, last.fresh]).toEqual([1, false, true]);
  wait(0.6);
  expect(last.hush).toBeLessThan(0.05);
  // Their heart takes longer to believe it.
  expect(last.pulse).toBeGreaterThan(0.5);
  dive(1, 'ready');
  expect(heard('air_gasp')).toBe(1);
  expect(empty).toEqual([true, false]);
  expect(worn[0]).toBe(1);
});

it('is a smaller gasp for whoever gets there early', () => {
  dive(0, 'ascending');
  wait(1);
  dive(0.3, 'ascending');
  expect(heard('air_fight')).toBe(0);
  expect(heard('air_gasp')).toBe(1);
  expect(worn[0]).toBeLessThan(0.6);
});

it('does not gasp when they black out or load a save', () => {
  dive(0, 'ascending');
  wait(10);
  bus.emit('survival:collapsed', { strain: 'air', position: [0, 0, 0] });
  dive(0.1, 'recovering');
  dive(0, 'ascending');
  bus.emit('save:loaded', {} as GameEventMap['save:loaded']);
  dive(0.1, 'recovering');
  expect(heard('air_gasp')).toBe(0);
  expect(empty).toEqual([true, false, true, false]);
  expect(last.hush).toBe(0);
});
