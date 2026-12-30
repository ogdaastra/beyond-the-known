import { afterEach, expect, it, vi } from 'vitest';
import { createRest, frameBegan } from './rest';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('works between two frames, for no longer than there is, and says if there was no time', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  let clock = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  const given: number[] = [];
  const rest = createRest(4, (ms) => void given.push(ms));
  /** A frame that the processor works on for so long, and then the wait for the next one. */
  const frame = (busy: number) => {
    const start = clock;
    frameBegan(start);
    const rested = rest.ask();
    clock += busy;
    vi.runOnlyPendingTimers();
    clock = start + 22;
    return rested;
  };
  // Until it is known how long a frame takes, there is no telling how much is left.
  frame(14);
  expect(given).toEqual([]);
  for (let i = 0; i < 12; i++) frame(14);
  expect(given.at(-1)).toBe(4);
  expect(frame(18)).toBe(true);
  expect(given.at(-1)).toBeCloseTo(2.5);
  const { length } = given;
  expect(frame(20)).toBe(true);
  expect(given.length).toBe(length);
  expect(frame(14)).toBe(false);
  // Nobody works on after the end.
  rest.ask();
  rest.dispose();
  vi.runOnlyPendingTimers();
  expect(given.length).toBe(length + 1);
});
