import type { Vec2 } from '../contracts';

const { atan2, cos, floor, max, min, PI, sin } = Math;
const TURN = PI * 2;

/** Where everything ends up that somebody has lost: a level corner behind a fin of rock. */
export const HOARD = { at: [-171, -133] as Vec2, y: -25.35, radius: 3.6 } as const;

/** One wedge for each colour, all the way round, and what lies in it. */
export const BINS = 10;
/** Metres from the middle to each row of a wedge, and how many places there are in it. */
const ROWS = [
  [0.92, 1],
  [1.36, 2],
  [1.82, 2],
  [2.28, 3],
  [2.74, 3],
  [3.2, 4],
] as const;
export const PLACES = ROWS.reduce((sum, [, many]) => sum + many, 0);

export const wedge = (bin: number) => (bin / BINS) * TURN;

/** Where the place with this number is, from the middle, and how what lies there is turned. */
export function placeOf(slot: number): { readonly x: number; readonly z: number; turn: number } {
  const bin = floor(slot / PLACES);
  let left = slot % PLACES;
  for (const [far, many] of ROWS) {
    if (left >= many) {
      left -= many;
      continue;
    }
    // Neat, but laid by somebody with claws.
    const off = sin(slot * 7.3) * 0.05;
    const turn = wedge(bin) + ((left + 0.5) / many - 0.5) * (TURN / BINS) * 0.86;
    const out = far + off;
    return { x: sin(turn) * out, z: cos(turn) * out, turn: turn + sin(slot * 3.1) * 0.5 };
  }
  return { x: 0, z: 0, turn: 0 };
}

/** The last two wedges: what is pale, and what is dark or has no colour. */
const PALE = 8;
const DARK = 9;
/** Where each of the others begins, in degrees round the wheel, from red to pink. */
const STARTS = [-14, 19, 38, 66, 152, 193, 236, 284, 346];

/** Which wedge a colour belongs to. */
export function binOf(tint: number): number {
  const [r, g, b] = [(tint >> 16) & 255, (tint >> 8) & 255, tint & 255];
  const [high, low] = [max(r, g, b), min(r, g, b)];
  const strong = high ? (high - low) / high : 0;
  if (strong < 0.2 && high > 190) return PALE;
  if (strong < 0.2 || high < 92) return DARK;
  // The two axes across the wheel give the angle without asking which of the three is largest.
  let hue = (atan2(1.732 * (g - b), 2 * r - g - b) * 180) / PI;
  if (hue < -14) hue += 360;
  const bin = STARTS.findIndex((from, i) => hue >= from && hue < (STARTS[i + 1] ?? 360));
  return bin % (STARTS.length - 1);
}
