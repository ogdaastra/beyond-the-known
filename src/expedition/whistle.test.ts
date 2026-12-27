import { PerspectiveCamera } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Call, GameEventMap, GameServices, Vec3 } from '../contracts';
import { TypedEventBus } from '../core';
import { LONG, TWICE, Whistling } from './whistle';
import { WhistledBack } from './whistled-back';

const STEP = 1 / 30;
let bus: TypedEventBus;
let played: { cue: string; position?: Vec3 | undefined }[] = [];
let said: Call[] = [];
let news: GameEventMap['player:whistled'][] = [];
const about = { free: true, masked: false, open: true, blowing: false };
const hands = { down: false, quick: false, once: false };
const sky = { daylight: 1 };
const camera = new PerspectiveCamera();

const services = () =>
  ({
    bus,
    sky,
    clock: { paused: false },
    render: { camera },
    world: { heightAt: () => -90 },
    input: {
      isDown: () => hands.down,
      wasPressed: () => hands.quick,
      get once() {
        return hands.once;
      },
    },
    audio: {
      play: (cue: string, options?: { position?: Vec3 }) =>
        played.push({ cue, position: options?.position }),
    },
  }) as unknown as GameServices;

beforeEach(() => {
  bus = new TypedEventBus<GameEventMap>();
  played = [];
  news = [];
  said = [];
  Object.assign(about, { free: true, masked: false, open: true, blowing: false });
  Object.assign(hands, { down: false, quick: false, once: false });
  camera.position.set(4, -12, 7);
  camera.lookAt(4, -12, -20);
  bus.on('player:whistled', (each) => news.push(each));
  bus.on('player:called', ({ call }) => said.push(call));
});

describe('their whistle', () => {
  let lips: Whistling;
  const wait = (seconds: number, down = false) => {
    hands.down = down;
    for (let t = 0; t < seconds; t += STEP) lips.update(STEP);
  };
  const calls = () => news.map(({ call }) => call);

  beforeEach(() => {
    lips = new Whistling({
      free: () => about.free,
      masked: () => about.masked,
      open: () => about.open,
      blowing: () => about.blowing,
    });
    lips.init(services());
  });

  it('takes a real one from a microphone without playing it, and rows of them', () => {
    lips.blown('rising');
    expect(calls()).toEqual(['rising']);
    expect(played).toEqual([]);
    about.blowing = true;
    wait(2);
    expect(said).toEqual([]);
    about.blowing = false;
    lips.blown('rising');
    wait(1);
    expect(said).toEqual(['twice']);
    // The one that the game plays comes out of the headphones as well.
    wait(0.1, true);
    wait(0.3);
    lips.blown('falling');
    wait(4);
    expect(said).toEqual(['twice', 'rising']);
    about.free = false;
    lips.blown('rising');
    expect(calls()).toHaveLength(3);
  });

  it('goes up for a tap and down for as long as the key is held', () => {
    wait(0.1, true);
    expect(calls()).toEqual([]);
    wait(2);
    expect(calls()).toEqual(['rising']);
    wait(4, true);
    // One for each time that the key goes down, however long that lasts.
    expect(calls()).toEqual(['rising', 'falling']);
    wait(1);
    expect(calls()).toEqual(['rising', 'falling']);
    expect(news[0]).toEqual({ call: 'rising', position: [4, -12, 7], open: true, under: false });
  });

  it('takes a key that went down too early from the end of the last one', () => {
    wait(0.1, true);
    wait(0.5);
    wait(2, true);
    expect(calls()).toEqual(['rising', 'falling']);
    wait(4, true);
    expect(calls()).toHaveLength(2);
  });

  it('hears the quickest of taps', () => {
    hands.quick = true;
    lips.update(STEP);
    hands.quick = false;
    lips.update(STEP);
    expect(calls()).toEqual(['rising']);
  });

  it('takes a second press for the long one where nothing has to be held', () => {
    hands.once = true;
    wait(0.1, true);
    wait(TWICE + 0.1);
    expect(calls()).toEqual(['rising']);
    wait(2);
    wait(0.1, true);
    wait(0.15);
    wait(0.1, true);
    wait(3);
    expect(calls()).toEqual(['rising', 'falling']);
  });

  it('has one mouth, which may be busy', () => {
    wait(0.1, true);
    wait(0.1);
    // Again before the first one is over. It comes after it.
    wait(0.1, true);
    expect(calls()).toEqual(['rising']);
    wait(3);
    expect(calls()).toEqual(['rising', 'rising']);
    about.free = false;
    wait(0.1, true);
    wait(0.5);
    wait(0.2, true);
    about.free = true;
    wait(LONG + 0.5, true);
    expect(calls()).toHaveLength(2);
  });

  const SHORT = 0.1;
  const HELD = 0.45;
  const rows: [Call, readonly number[]][] = [
    ['rising', [SHORT]],
    ['falling', [HELD]],
    ['twice', [SHORT, SHORT]],
    ['thrice', [SHORT, SHORT, SHORT]],
    ['short-long', [SHORT, HELD]],
    ['long-short', [HELD, SHORT]],
  ];
  it.each(rows)('makes %s of a row, pressed fast or slowly', (call, presses) => {
    for (const gap of [0.08, 0.3, 1]) {
      said = [];
      for (const press of presses) {
        wait(press, true);
        wait(gap);
      }
      wait(9);
      expect(said).toEqual([call]);
    }
  });

  it('makes the same rows where nothing has to be held', () => {
    hands.once = true;
    const tap = (gap: number) => {
      wait(0.1, true);
      wait(gap);
    };
    tap(0.6);
    tap(9);
    // Short, and then two quick ones for the long one.
    tap(0.6);
    tap(0.15);
    tap(9);
    expect(said).toEqual(['twice', 'short-long']);
  });

  it('is two calls when they take their time', () => {
    for (let i = 0; i < 2; i++) {
      wait(0.1, true);
      wait(2.5);
    }
    expect(said).toEqual(['rising', 'rising']);
  });

  it('sounds like their mask in it, and has words only once', () => {
    about.masked = true;
    bus.emit('player:medium-changed', { medium: 'water', depth: 12 });
    for (let i = 0; i < 2; i++) {
      wait(0.1, true);
      wait(2);
    }
    expect(played.map(({ cue }) => cue)).toEqual(['whistle_rising_mask', 'whistle_rising_mask_on']);
    expect(news.every(({ under }) => under)).toBe(true);
  });
});

describe('something that whistles back', () => {
  let luck = 0;
  let there: WhistledBack;
  const wait = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.1) there.update(0.1);
  };
  const whistle = (call: Call = 'rising') => {
    bus.emit('player:called', { call, position: [4, -12, 7], open: true, under: true });
  };
  const often = () => {
    for (let i = 0; i < 3; i++) {
      whistle();
      wait(3);
    }
  };

  beforeEach(() => {
    luck = 0.1;
    sky.daylight = 0;
    there = new WhistledBack(undefined, () => luck);
    there.init(services());
    wait(300);
  });

  it('does it from behind, comes closer once, and is never heard again', () => {
    whistle();
    wait(20);
    expect(played).toEqual([]);
    often();
    wait(9);
    expect(played.map(({ cue }) => cue)).toEqual(['whistle_back']);
    const [x, y, z] = played[0]?.position ?? [0, 0, 0];
    // They look towards -z.
    expect(z - 7).toBeGreaterThan(20);
    expect(y).toBeLessThan(-12);
    const first = Math.hypot(x - 4, z - 7);
    whistle('falling');
    wait(6);
    expect(played.map(({ cue }) => cue)).toEqual(['whistle_back', 'whistle_back_low']);
    const [a, , b] = played[1]?.position ?? [0, 0, 0];
    expect(Math.hypot(a - 4, b - 7)).toBeLessThan(first - 10);
    often();
    often();
    wait(30);
    expect(played).toHaveLength(2);
  });

  it('gives a whole row back', () => {
    for (let i = 0; i < 3; i++) {
      whistle('short-long');
      wait(3);
    }
    wait(12);
    expect(played.map(({ cue }) => cue)).toEqual(['whistle_back', 'whistle_back_low']);
    expect(played[1]?.position).toEqual(played[0]?.position);
  });

  it('leaves whoever is in the light alone, and most of the others', () => {
    sky.daylight = 1;
    often();
    wait(20);
    sky.daylight = 0;
    luck = 0.9;
    often();
    wait(20);
    expect(played).toEqual([]);
  });

  it('does it from where somebody is, if there is anybody', () => {
    there.dispose();
    there = new WhistledBack(
      () => [1, -20, 2],
      () => luck,
    );
    there.init(services());
    wait(300);
    often();
    wait(9);
    expect(played.map(({ position }) => position)).toEqual([[1, -20, 2]]);
  });
});
