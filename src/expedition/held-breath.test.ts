import { beforeEach, expect, it } from 'vitest';
import type { GameEventMap, GameServices } from '../contracts';
import { TypedEventBus } from '../core';
import { breathSeconds, HeldBreath, LONGEST } from './held-breath';

const STEP = 1 / 30;
let bus: TypedEventBus;
let chest: HeldBreath;
let played: string[] = [];
let news: GameEventMap['player:breath-held'][] = [];
const about = { free: true, pace: 0, fear: 0, down: false, condition: 1, fresh: 0 };

/** Seconds that pass, or fewer if they breathe again before that. */
const wait = (seconds: number, down: boolean): number => {
  about.down = down;
  let went = 0;
  for (; went < seconds; went += STEP) {
    const held = chest.holding;
    chest.update(STEP);
    if (held && !chest.holding) break;
  }
  return went;
};
const heard = (name: string) => played.filter((cue) => cue.replace(/_on$/, '') === name).length;

beforeEach(() => {
  bus = new TypedEventBus<GameEventMap>();
  Object.assign(about, { free: true, pace: 0, fear: 0, down: false, condition: 1, fresh: 0 });
  played = [];
  news = [];
  chest = new HeldBreath({
    free: () => about.free,
    pace: () => about.pace,
    fear: () => about.fear,
  });
  bus.on('player:breath-held', (each) => news.push(each));
  chest.init({
    bus,
    clock: { paused: false },
    input: { isDown: () => about.down },
    audio: { play: (cue: string) => played.push(cue) },
    survival: about,
  } as unknown as GameServices);
});

it('is quiet for as long as the key is held, and lets go with it', () => {
  wait(4, true);
  expect(chest.holding).toBe(true);
  expect(chest.hush).toBeGreaterThan(0.95);
  expect(played).toEqual(['hold_in']);
  wait(1, false);
  expect(chest.holding).toBe(false);
  wait(1, false);
  expect(chest.hush).toBeLessThan(0.05);
  expect(played).toEqual(['hold_in', 'hold_out']);
  expect(news.map(({ held, lost }) => [held, lost])).toEqual([
    [true, false],
    [false, false],
  ]);
  // Nobody hears a breath that was let go of in time.
  expect(chest.gasp).toBe(0);
});

it('lasts longer after a good night, and takes as much longer to come back', () => {
  const round = (fresh: number) => {
    about.fresh = fresh;
    const held = wait(60, true);
    let back = 0;
    about.down = false;
    for (; chest.used > 0; back += STEP) chest.update(STEP);
    return { held, back };
  };
  const [tired, best] = [round(0), round(1)];
  expect(best.held).toBeCloseTo(breathSeconds(1), 0);
  expect(best.held / tired.held).toBeCloseTo(1.5, 1);
  // Otherwise a tank of air would last longer too.
  expect(best.held / best.back).toBeCloseTo(tired.held / tired.back, 1);
  expect(breathSeconds(0)).toBe(LONGEST);
});

it('gets harder, and ends in a gasp for whoever does not stop', () => {
  expect(wait(60, true)).toBeCloseTo(LONGEST, 0);
  expect(heard('hold_heave')).toBeGreaterThan(5);
  expect(heard('hold_gasp')).toBe(1);
  expect(news.at(-1)).toMatchObject({ held: false, lost: true });
  expect(chest.gasp).toBeGreaterThan(0.9);
  // The key is still down, and that is not another breath.
  wait(12, true);
  expect(chest.holding).toBe(false);
  // Nor can it be done again at once.
  wait(0.1, false);
  wait(0.5, true);
  expect(chest.holding).toBe(true);
});

it('is over sooner for whoever swims or is afraid', () => {
  about.fear = 1;
  const afraid = wait(60, true);
  wait(30, false);
  about.pace = 4;
  const hurried = wait(60, true);
  expect(afraid).toBeGreaterThan(15);
  expect(afraid).toBeLessThan(20);
  expect(hurried).toBeGreaterThan(7);
  expect(hurried).toBeLessThan(11);
});

it('gives nobody a second breath before they have had time for one', () => {
  wait(60, true);
  wait(1, false);
  wait(1, true);
  expect(chest.holding).toBe(false);
  wait(3, true);
  expect(chest.holding).toBe(true);
  // What is left of it is less than before.
  expect(wait(60, true)).toBeLessThan(LONGEST * 0.4);
});

it('leaves them breathing for a good part of the time, however short each one is', () => {
  // Air is only spent in between, so this is what keeps anybody from staying down for ever.
  let breathing = 0;
  for (let t = 0; t < 200; t += STEP) {
    about.down = !chest.holding;
    chest.update(STEP);
    if (!chest.holding) breathing += STEP;
  }
  expect(breathing / 200).toBeGreaterThan(0.2);
});

it('ends with a blow, without air in the tank, and with anything that takes them away', () => {
  wait(2, true);
  chest.lose();
  expect(heard('hold_gasp')).toBe(1);
  wait(20, false);
  wait(2, true);
  bus.emit('player:dive-changed', { depth: 9, breath: 0, phase: 'ascending' });
  wait(1, true);
  expect(chest.holding).toBe(false);
  expect(heard('hold_gasp')).toBe(2);
  bus.emit('player:dive-changed', { depth: 0, breath: 1, phase: 'ready' });
  wait(20, false);
  wait(2, true);
  about.free = false;
  wait(1, true);
  expect(chest.holding).toBe(false);
  expect(heard('hold_gasp')).toBe(2);
});

it('gasps for air once what they held it for is over, whether or not they still did', () => {
  let over = false;
  chest = new HeldBreath({
    free: () => about.free,
    pace: () => about.pace,
    fear: () => about.fear,
    relieved: () => over,
  });
  chest.init({
    bus,
    clock: { paused: false },
    input: { isDown: () => about.down },
    audio: { play: (cue: string) => played.push(cue) },
    survival: about,
  } as unknown as GameServices);
  wait(3, true);
  over = true;
  chest.relieve();
  expect(chest.holding).toBe(false);
  // The key is still down, and nobody is left to hear it.
  wait(1, true);
  expect(chest.holding).toBe(false);
  expect(chest.gasp).toBe(0);
  expect(played).toEqual(['hold_in', 'hold_relief']);
  wait(1, false);
  chest.relieve();
  expect(heard('hold_relief')).toBe(2);
});
