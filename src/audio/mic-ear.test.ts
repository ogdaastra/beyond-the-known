import { describe, expect, it } from 'vitest';
import { LOOK, MicEar } from './mic-ear';

const RATE = 48000;
const { PI, exp, min, sin } = Math;
const amp = (decibels: number) => 10 ** (decibels / 20);
type Sound = (t: number) => number;

/** The same hiss every time. */
function hiss(): Sound {
  let seed = 7;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };
}
/** From `a` to `b` hertz in so many seconds, with soft ends. */
const note =
  (a: number, b: number, long: number): Sound =>
  (t) =>
    t < 0 || t > long
      ? 0
      : sin(2 * PI * (a * t + ((b - a) * t * t) / (2 * long))) *
        min(1, t / 0.04, (long - t) / 0.04);
const talk =
  (long: number): Sound =>
  (t) => {
    if (t < 0 || t > long) return 0;
    let sum = 0;
    for (let i = 1; i < 14; i++) sum += sin(2 * PI * 140 * i * t + i * i) / i;
    // In syllables, as anybody talks.
    return 0.4 * sum * (0.55 + 0.45 * sin(2 * PI * 3.5 * t));
  };
const breath = (long: number): Sound => {
  const air = hiss();
  return (t) => (t < 0 || t > long ? 0 : air(t) * sin((PI * t) / long) ** 2);
};
const knock = (): Sound => {
  const wood = hiss();
  return (t) => (t < 0 ? 0 : (wood(t) + sin(2 * PI * 210 * t)) * exp(-t * 22));
};

/** What is made of `sound`, which begins after two seconds in a room that is never quite silent. */
function listen(
  sound: Sound,
  {
    loud = -20,
    room = -60,
    fps = 60,
    game = null as Sound | null,
    leak = -30,
    key = Infinity,
  } = {},
) {
  const calls: string[] = [];
  const kinds = new Set<string>();
  const ear = new MicEar((call) => calls.push(call));
  const air = hiss();
  const seconds = 4.5;
  const mic = new Float32Array(seconds * RATE);
  const own = new Float32Array(seconds * RATE);
  for (let i = 0; i < mic.length; i++) {
    const t = i / RATE;
    own[i] = game ? game(t - 2) * 0.5 : 0;
    // It takes a tenth of a second to come out of the headphones and back in.
    mic[i] = amp(room) * air(t) + amp(loud) * sound(t - 2) + amp(leak) * (own[i - 4800] ?? 0);
  }
  let top = 0;
  for (let at = LOOK; at < mic.length; at += RATE / fps) {
    const part = (all: Float32Array) => all.subarray(Math.floor(at) - LOOK, Math.floor(at));
    ear.hear(part(mic), game && part(own), RATE, 1 / fps, key);
    if (ear.heard) kinds.add(ear.heard);
    top = Math.max(top, ear.loud);
  }
  return { calls, kinds: [...kinds], top };
}
const silence: Sound = () => 0;

describe('a microphone', () => {
  it.each([50, 20])('knows a short whistle from a long one at %i frames a second', (fps) => {
    expect(listen(note(1200, 1500, 0.35), { fps }).calls).toEqual(['rising']);
    expect(listen(note(1500, 1400, 1.2), { fps }).calls).toEqual(['falling']);
    // Whoever slides far enough has said it already.
    expect(listen(note(1900, 1100, 0.4), { fps }).calls).toEqual(['falling']);
    expect(listen(note(1000, 1900, 1.1), { fps }).calls).toEqual(['rising']);
  });

  it('hears somebody talk, and the louder the plainer', () => {
    const soft = listen(talk(2), { loud: -36 });
    const loud = listen(talk(2), { loud: -8 });
    for (const { kinds, calls } of [soft, loud]) {
      expect(kinds).toContain('voice');
      expect(calls).toEqual([]);
    }
    expect(loud.top).toBeGreaterThan(soft.top + 0.2);
  });

  it('hears something fall over, but not a key that is being pressed', () => {
    expect(listen(knock(), { loud: -14 }).kinds).toContain('knock');
    expect(listen(knock(), { loud: -26, key: 0.05 }).kinds).toEqual([]);
  });

  it('takes neither breath nor a fan for anybody', () => {
    expect(listen(breath(1.2), { loud: -36 })).toMatchObject({ kinds: [], calls: [] });
    expect(listen(silence, { room: -34 }).kinds).toEqual([]);
  });

  it('knows the game when it comes out of the headphones, and the player over it', () => {
    for (const leak of [-40, -20])
      for (const game of [note(1200, 1500, 0.4), note(1500, 1300, 1.4), talk(2), knock()])
        expect(listen(silence, { game, leak })).toMatchObject({ kinds: [], calls: [] });
    // Headphones let more of a high note out than of the sea that it learned the leak from.
    const sea = (t: number) => 0.2 * sin(2 * PI * 170 * t);
    for (const high of [note(1200, 1500, 0.4), note(1500, 1300, 1.4)]) {
      const game: Sound = (t) => sea(t) + 0.4 * high(t);
      const out: Sound = (t) => amp(-60) * sea(t) + amp(-40) * high(t);
      expect(listen((t) => out(t - 0.1), { loud: 0, room: -80, game, leak: -200 })).toMatchObject({
        kinds: [],
        calls: [],
      });
    }
    expect(listen(talk(2), { game: breath(2.5), leak: -34 }).kinds).toContain('voice');
  });
});
