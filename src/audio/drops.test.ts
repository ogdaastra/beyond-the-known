import { expect, it, vi } from 'vitest';
import { Drops } from './drops';
import { stands } from './field';
import type { Library } from './library';

/** A minute of drops: what each direction got, and where in the recording every drop was. */
function minute(rate: number, level = 0.3) {
  const loud = stands.map(() => 0);
  const from: number[] = [];
  /** Seconds of the recording that each of them gets through, and whether it asks for enough. */
  const heard: { of: number; asked: boolean }[] = [];
  const context = {
    currentTime: 0,
    createChannelMerger: () => ({ connect: vi.fn() }),
    createGain: () => {
      const gain = { value: 0 };
      const connect = (_: unknown, __: number, to: number) => {
        loud[to] = (loud[to] ?? 0) + gain.value ** 2;
      };
      return { gain, connect, disconnect: vi.fn() };
    },
    createBufferSource: () => {
      const playbackRate = { value: 1 };
      const asked = { at: 0, long: 0 };
      return {
        playbackRate,
        connect: vi.fn(),
        start: (at: number, inside: number, long: number) => {
          from.push(inside);
          Object.assign(asked, { at, long });
        },
        stop: (end: number) => {
          const goes = end - asked.at;
          heard.push({ of: goes * playbackRate.value, asked: asked.long > goes });
        },
      };
    },
  };
  const drops = new Drops(
    context as unknown as BaseAudioContext,
    { get: () => ({ duration: 2 }) } as unknown as Library,
    'world/rain-tin-1',
    {} as AudioNode,
    0.25,
  );
  for (; context.currentTime < 60; context.currentTime += 0.2)
    drops.fall(rate, level, { above: 1.3, reach: 3 });
  return { loud, from, heard };
}

it('comes from all round alike, however somebody turns', () => {
  const { loud, from } = minute(60);
  expect(from.length / 60).toBeGreaterThan(50);
  expect(from.length / 60).toBeLessThan(70);
  expect(new Set(from).size).toBe(8);
  const sides = loud.filter((_, i) => {
    const up = stands[i]?.[1] ?? 0;
    return up > 0.3 && up < 0.9;
  });
  expect(sides).toHaveLength(4);
  expect(Math.max(...sides) / Math.min(...sides)).toBeLessThan(1.6);
});

it('lets every drop end, however slowly it is played, and none run into the next', () => {
  const { heard } = minute(20);
  expect(heard.length).toBeGreaterThan(500);
  for (const { of, asked } of heard) {
    expect(of).toBeCloseTo(0.25, 6);
    // Chrome counts what it is asked for as seconds that go by.
    expect(asked).toBe(true);
  }
});

it('is silent when it is dry', () => {
  expect(minute(0).from).toHaveLength(0);
  expect(minute(20, 0).from).toHaveLength(0);
  expect(minute(NaN).from).toHaveLength(0);
});
