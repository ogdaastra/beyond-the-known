import { afterEach, expect, it, vi } from 'vitest';
import { askForSpeedTest, speedTestAsked } from './speed-flag';
import { causesOf, firstDraws, loadingSteps, readingOf } from './speed-test';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('counts a frame as a stutter only where somebody would see it', () => {
  const frames = Array.from({ length: 100 }, () => 11);
  const read = (late: number[]) =>
    readingOf({ frameMs: [...frames, ...late], cpuMs: [4, 6] }).stutters;
  expect(read([])).toBe(0);
  // Twice as long as the others, but still gone in a moment.
  expect(read([22])).toBe(0);
  expect(read([33, 60])).toBe(2);
  // On a slow computer all of them are long, and none stands out.
  expect(readingOf({ frameMs: frames.map(() => 40), cpuMs: [] }).stutters).toBe(0);
});

it('tells a late frame that the graphics card held up from one that nobody can explain', () => {
  const card = Array.from({ length: 40 }, (_, i) => (i === 18 ? 35 : i === 30 ? undefined : 20));
  const late = [
    { frame: 5, cause: 'render' },
    { frame: 10, cause: 'outside the game' },
    { frame: 20, cause: 'outside the game' },
    { frame: 31, cause: 'outside the game' },
  ];
  const frameMs = card.map(() => 33);
  expect(causesOf({ late, frameMs }, card)).toEqual({
    render: 1,
    'the graphics card': 1,
    'outside the game': 2,
  });
  expect(causesOf({ late, frameMs }, [])).toEqual({ render: 1, 'outside the game': 3 });
  // A little too slow for a screen that shows a picture every 22 ms.
  const tight = card.map((_, i) => (i === 9 ? 23 : 20));
  expect(causesOf({ late, frameMs: card.map(() => 22.2) }, tight)).toEqual({
    render: 1,
    'the graphics card': 1,
    'outside the game': 2,
  });
});

it('reads the speed from all of the time and not from the usual frame', () => {
  const { fps, p95, worst, cpu } = readingOf({ frameMs: [10, 10, 10, 70], cpuMs: [4, 6] });
  expect(fps).toBeCloseTo(40);
  expect([worst, cpu]).toEqual([70, 5]);
  expect(p95).toBe(10);
  expect(readingOf({ frameMs: [], cpuMs: [] }).fps).toBe(0);
});

it('is asked for once, and the next time the game is back', () => {
  const kept = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
    removeItem: (key: string) => kept.delete(key),
  });
  expect(speedTestAsked()).toBeNull();
  askForSpeedTest({ preset: 'low' });
  expect(speedTestAsked()).toEqual({ preset: 'low' });
  expect(speedTestAsked()).toBeNull();
});

it('tells the steps of loading apart by the marks they leave', () => {
  const marks = [
    { name: 'loaded: the land', startTime: 1500 },
    { name: 'something else', startTime: 1700 },
    { name: 'loaded: the sea', startTime: 4000 },
  ];
  expect(loadingSteps(marks)).toEqual(['the land 1.5', 'the sea 2.5']);
});

it('tells when shaders were first drawn with', () => {
  const marks = [
    { name: 'loaded: the land', startTime: 1500 },
    { name: 'drawn: 12 in 0.8', startTime: 4210 },
  ];
  expect(firstDraws(marks)).toEqual(['12 in 0.8 until 4.2']);
});
