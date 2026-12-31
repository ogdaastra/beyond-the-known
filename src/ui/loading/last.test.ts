import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { keepLoading, lastLoading } from './last';

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it('remembers how smoothly the last game was loaded', () => {
  expect(lastLoading()).toBeNull();
  keepLoading({
    build: 'abc1234',
    seconds: 26.04,
    smooth: { seconds: 25, pictures: 500, stops: 12, stood: 2.5, longest: 0.41 },
  });
  expect(lastLoading()).toBe(
    '26.0 s, build abc1234, 20 fps, stood still 12 times for 2.5 s, at most 0.4 s',
  );
});
