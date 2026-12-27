import { describe, expect, it } from 'vitest';
import { BACK, farOf, metresOf, plate, relief, telling } from './relief';

const [WIDE, HIGH] = [128, 72];
/** Four bytes for every point. */
const sheet = (at: (x: number, y: number) => readonly [number, number, number, number]) => {
  const out = new Uint8Array(WIDE * HIGH * 4);
  for (let y = 0; y < HIGH; y++)
    for (let x = 0; x < WIDE; x++) out.set(at(x, y), 4 * (y * WIDE + x));
  return out;
};
const byte = (metres: number) => Math.round(farOf(metres) * 255);

describe('a picture that knows how far off everything is', () => {
  it('keeps a distance to within a few parts in a hundred', () => {
    for (const metres of [0.5, 2, 9, 40, 200])
      expect(Math.abs(metresOf(byte(metres) / 255) / metres - 1)).toBeLessThan(0.03);
  });
  it('is not worth keeping when it shows the dark, or a wall before their nose', () => {
    const lit = (far: number, light: number) => ({
      pixels: sheet(() => [light, light, light, byte(far)]),
    });
    expect(telling(lit(12, 120))).toBe(true);
    expect(telling(lit(12, 4))).toBe(false);
    expect(telling(lit(0.6, 120))).toBe(false);
  });
  it('is stored with its top first', () => {
    const pixels = sheet((_, y) => [y, 0, 0, 200]);
    const look = plate({ width: WIDE, height: HIGH, pixels, fov: 70 }, 'look');
    expect(look[0]).toBe(HIGH - 1);
    expect(look[3]).toBe(255);
    expect(plate({ width: WIDE, height: HIGH, pixels, fov: 70 }, 'far')[0]).toBe(200);
  });
  it('comes apart where something stands before something else, and what is behind goes on', () => {
    // A red post two metres off, before a blue sea at eighty.
    const post = (x: number) => x > 58 && x < 68;
    const far = sheet((x) => {
      const d = byte(post(x) ? 2 : 80);
      return [d, d, d, 255];
    });
    const look = sheet((x) => (post(x) ? [220, 0, 0, 255] : [0, 60, 200, 255]));
    const { shape, behind, near } = relief(WIDE, HIGH, look, far);
    const whole = (x: number) => shape[2 * (36 * WIDE + x) + 1] ?? 0;
    expect(whole(20)).toBe(255);
    expect(whole(63)).toBe(255);
    expect(whole(58)).toBe(0);
    const [w] = BACK;
    const at = 4 * (18 * w + w / 2 - 1);
    expect(behind[at + 2]).toBeGreaterThan(3 * (behind[at] ?? 0));
    expect(metresOf((behind[at + 3] ?? 0) / 255)).toBeGreaterThan(30);
    expect(near).toBeGreaterThan(1.8);
  });
});
