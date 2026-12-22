import { expect, it } from 'vitest';
import { CAUSTIC_PEAK, causticLight } from './caustics';

it('gathers sunlight into bright lines without adding any', () => {
  const light = causticLight();
  const size = Math.sqrt(light.length / 3);
  expect(Number.isInteger(size)).toBe(true);
  for (const channel of [0, 1, 2]) {
    let sum = 0;
    let bright = 0;
    for (let i = channel; i < light.length; i += 3) {
      sum += light[i] ?? 0;
      if ((light[i] ?? 0) > CAUSTIC_PEAK / 2) bright++;
    }
    const all = size * size;
    expect(sum / all).toBeCloseTo(1, 3);
    // Lines, not blots: a small share of the bed holds the brightest light.
    expect(bright / all).toBeGreaterThan(0.005);
    expect(bright / all).toBeLessThan(0.15);
  }
});

it('meets itself at every edge', () => {
  const light = causticLight();
  const size = Math.sqrt(light.length / 3);
  const at = (x: number, y: number) => light[(y * size + x) * 3 + 1] ?? 0;
  const step = (x0: number, x1: number) => {
    let sum = 0;
    for (let y = 0; y < size; y++) sum += Math.abs(at(x0, y) - at(x1, y));
    return sum / size;
  };
  let usual = 0;
  for (let x = 1; x < size; x++) usual += step(x - 1, x) / (size - 1);
  expect(step(size - 1, 0)).toBeLessThan(usual * 1.8);
});
