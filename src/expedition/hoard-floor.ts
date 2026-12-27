import type { BufferGeometry } from 'three';
import { BINS, HOARD, placeOf, PLACES, wedge } from '../core/hoard';
import { Carver, blend, dice, lumps, shade, TAU, type Shade } from './carve';
import { valve } from './early-finds';

const { cos, floor, hypot, max, min, sin, sqrt } = Math;

/** Metres that the ground was measured over, how many places there are along each side, and between two. */
const WIDE = HOARD.radius * 2 + 0.8;
export const GRID = 33;
const STEP = WIDE / (GRID - 1);
/** Bits of stone, shell and glass in each wedge. */
const BITS = 32;
/** What the sea bed has to offer in each colour, by day and up close. */
const colours: readonly (readonly [dark: number, light: number, glass: number])[] = [
  [0x7c2a22, 0xc4553f, 0xb8433a],
  [0x9a5426, 0xe09a55, 0xe0903c],
  [0xa8842c, 0xefd27a, 0xf0c94f],
  [0x47703a, 0x9dbd6a, 0x5fae62],
  [0x2b7a70, 0x7fcfbe, 0x4fc4ae],
  [0x33557f, 0x86aed6, 0x4f86cf],
  [0x59407a, 0xa98cc8, 0x8a66c0],
  [0xb0627c, 0xf0b4c2, 0xe889a6],
  [0xcfc6b2, 0xfaf6ea, 0xe6f2ee],
  [0x1c1f23, 0x555b62, 0x2d3a42],
];

/**
 * How high the ground is all over it, to be sent to whoever makes the shape. Null where nothing is
 * loaded yet. Under the rock beside it there is no ground at all, and nothing is laid out either.
 */
export function groundOf(high: (x: number, z: number) => number | null): Float32Array | null {
  const out = new Float32Array(GRID * GRID);
  const level = high(...HOARD.at);
  if (level === null) return null;
  for (let i = 0; i < out.length; i++) {
    out[i] =
      high(
        HOARD.at[0] - WIDE / 2 + (i % GRID) * STEP,
        HOARD.at[1] - WIDE / 2 + floor(i / GRID) * STEP,
      ) ?? level;
  }
  return out;
}

/**
 * Small things that were laid out there by their colours, round and round, long before anybody came
 * who had anything to lose. Its origin is the middle of it at `HOARD.y`.
 */
export function hoardFloor(ground: Float32Array): BufferGeometry {
  const c = new Carver();
  const roll = dice(41);
  const high = (x: number, z: number) => {
    const [i, j] = [(x + WIDE / 2) / STEP, (z + WIDE / 2) / STEP];
    const [a, b] = [min(GRID - 2, max(0, floor(i))), min(GRID - 2, max(0, floor(j)))];
    const at = (u: number, v: number) => ground[(b + v) * GRID + a + u] ?? HOARD.y;
    const [u, v] = [i - a, j - b];
    const row = (n: number) => at(0, n) * (1 - u) + at(1, n) * u;
    return row(0) * (1 - v) + row(1) * v - HOARD.y;
  };
  const places = Array.from({ length: BINS * PLACES }, (_, slot) => placeOf(slot));
  const clear = (x: number, z: number, r: number) =>
    places.every((place) => hypot(place.x - x, place.z - z) > 0.1 + r);
  const laid: [x: number, z: number, r: number][] = [];
  for (let bin = 0; bin < BINS; bin++) {
    const [dark, light, clearer] = colours[bin] ?? [0, 0, 0];
    const [low, up, glass] = [shade(dark), shade(light, 0.06), shade(clearer, 0.55)];
    for (let n = 0, tries = 0; n < BITS && tries < BITS * 12; tries++) {
      const out = 0.5 + (HOARD.radius - 0.55) * sqrt(roll());
      // Kept apart by a finger's breadth of bare sand from what is on either side of it.
      const turn = wedge(bin) + roll(-0.43, 0.43) * (TAU / BINS);
      const r = roll(0.022, 0.05) * (0.8 + 0.22 * out);
      const [x, z] = [sin(turn) * out, cos(turn) * out];
      if (!clear(x, z, r) || laid.some(([a, b, s]) => hypot(a - x, b - z) < (s + r) * 0.95))
        continue;
      laid.push([x, z, r]);
      n++;
      const at = [x, high(x, z) + r * 0.22, z] as const;
      const spin = [roll(-0.25, 0.25), roll(0, TAU), roll(-0.25, 0.25)] as const;
      const own = roll(0, 1);
      const kind = roll();
      if (kind < 0.16) {
        const tints = [blend(low, up, 0.3), up, blend(up, shade(0xfff6ec, 0.3), 0.6)] as const;
        valve(c, r * 1.5, tints, 3, { at, turn: [0, spin[1], 0] });
        continue;
      }
      const worn = kind > 0.72;
      const from: Shade = worn ? blend(glass, up, 0.25 * own) : blend(low, up, own * 0.8);
      const to: Shade = worn ? glass : up;
      c.rock(
        ({ x: a, y: b, z: d, rise }) => blend(from, to, 0.35 + rise + lumps(a * 3, b * 3, d * 3)),
        {
          ...{
            size: [r, r * roll(0.42, 0.75), r * roll(0.66, 1)],
            seed: n + bin * 97,
            cuts: worn ? 7 : 0,
          },
          ...{ edge: 9, lump: 0.12, rough: 0.01, detail: 1, at, turn: spin },
        },
      );
    }
  }
  return c.build(0);
}
