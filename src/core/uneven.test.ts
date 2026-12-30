import { describe, expect, it } from 'vitest';
import { uneven } from './uneven';

describe('an uneven swing', () => {
  const swings: number[] = [];
  const tops: number[] = [];
  let [last, top] = [0, 0];
  for (let i = 1; i < 60_000; i++) {
    const [before, now] = [uneven((i - 1) * 0.01), uneven(i * 0.01)];
    top = Math.max(top, now);
    if (before >= 0 || now < 0) continue;
    swings.push(i * 0.01 - last);
    tops.push(top);
    [last, top] = [i * 0.01, 0];
  }

  it('swings as often as a sine over a long time', () => {
    const mean = swings.slice(1).reduce((sum, one) => sum + one, 0) / (swings.length - 1);
    expect(Math.abs(mean - Math.PI * 2)).toBeLessThan(0.15);
  });

  it('never leaves its range, and still gets near the top', () => {
    expect(Math.max(...tops)).toBeLessThanOrEqual(1);
    expect(Math.min(...tops.slice(1))).toBeGreaterThan(0.7);
  });

  it('has swings of clearly different lengths', () => {
    const kept = swings.slice(1);
    expect(Math.max(...kept) / Math.min(...kept)).toBeGreaterThan(1.3);
  });
});
