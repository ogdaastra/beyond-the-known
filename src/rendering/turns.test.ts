import type { WebGLRenderer } from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createTurns } from './turns';

/** A driver that takes so many milliseconds for whatever it is handed. */
function setup(takes = 60) {
  const sent: number[] = [];
  const gl = {
    SIGNALED: 1,
    fenceSync: () => {
      sent.push(performance.now());
      return { done: performance.now() + takes };
    },
    getSyncParameter: ({ done }: { done: number }) => (performance.now() >= done ? 1 : 0),
    deleteSync: vi.fn(),
    flush: vi.fn(),
  };
  return { sent, turns: createTurns({ getContext: () => gl } as unknown as WebGLRenderer) };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
});
afterEach(() => {
  vi.useRealTimers();
});

it('hands everything over at once while nobody looks on', async () => {
  const { turns } = setup();
  const work = vi.fn();
  await turns.deal([1, 2, 3], work);
  expect(work.mock.calls).toEqual([[[1, 2, 3]]]);
});

it('hands over one piece at a time, and leaves the screen its turn in between', async () => {
  const { sent, turns } = setup();
  turns.begin();
  const pieces: number[] = [];
  const all = turns.deal([1, 2, 3], (some) => pieces.push(...some));
  await vi.advanceTimersByTimeAsync(50);
  expect(pieces).toEqual([1]);
  await vi.advanceTimersByTimeAsync(1000);
  await all;
  expect(pieces).toEqual([1, 2, 3]);
  for (const [i, at] of sent.entries())
    if (i) expect(at - (sent[i - 1] ?? 0)).toBeGreaterThanOrEqual(64);
});

it('makes the pieces larger for a quick driver, and never too many for a slow one', async () => {
  const many = Array.from({ length: 2400 }, (_, i) => i);
  const count = async (takes: number) => {
    const { turns } = setup(takes);
    turns.begin();
    const sizes: number[] = [];
    const all = turns.deal(many, (some) => sizes.push(some.length));
    await vi.advanceTimersByTimeAsync(60_000);
    await all;
    expect(sizes.reduce((sum, size) => sum + size, 0)).toBe(many.length);
    return sizes.length;
  };
  expect(await count(1)).toBeLessThan(8);
  expect(await count(500)).toBe(24);
});

it('lets whatever else waits have every second turn', async () => {
  const { turns } = setup();
  turns.begin();
  const order: string[] = [];
  let left = 2;
  turns.share(() => {
    if (!left) return false;
    left--;
    order.push('other');
    turns.sent(1);
    return true;
  });
  const all = turns.deal([1, 2, 3], () => order.push('piece'));
  await vi.advanceTimersByTimeAsync(2000);
  await all;
  expect(order).toEqual(['other', 'piece', 'other', 'piece', 'piece']);
});
