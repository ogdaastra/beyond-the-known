import type { Vec3 } from '../../contracts';
import { tone, type Mason } from '../city/mason';
import { posts, type Post } from './plan';

/** Half of a post, across the road and along it. */
const HALF = [0.62, 1.05] as const;

/**
 * One post of the old road. It leans a little with the ground that it stands in. The side to the road
 * has a groove, and what gave light in it still does. A broken one has only the lower half of that.
 */
function layPost(m: Mason, lights: Mason, { at: [x, ground, z], high, inward }: Post) {
  const [deep, broad] = HALF;
  const lean = 0.03 * Math.sin(1.7 * x + z);
  const at = (y: number, u: number, v: number): Vec3 => [
    x + v + 0.6 * lean * y,
    ground + y,
    z + inward * u + lean * y,
  ];
  // Narrower towards the top, and rounded off at the corners.
  const ring = (y: number, much: number, by = 0): Vec3[] => {
    const [a, b] = [deep * much, broad * much];
    const c = 0.24 * much;
    return [
      at(y + by, a, -b + c),
      at(y + by, a, b - c),
      at(y + by, a - c, b),
      at(y - by, -a + c, b),
      at(y - by, -a, b - c),
      at(y - by, -a, -b + c),
      at(y - by, -a + c, -b),
      at(y + by, a - c, -b),
    ];
  };
  const whole = high > 10;
  m.loft(
    [ring(-1.6, 1.9), ring(0.5, 1.75), ring(0.9, 1.3), ring(1.2, 1.2)],
    [tone.deep, tone.slate],
  );
  m.loft(
    whole
      ? [ring(1.2, 1.02), ring(high - 1.5, 0.78), ring(high - 1.2, 0.92), ring(high, 0.7)]
      : // Broken off across.
        [ring(1.2, 1.02), ring(high - 0.6, 0.9, 0.5)],
    whole ? [tone.slate, tone.pale, tone.slate] : [tone.slate],
  );
  // The light: a long narrow leaf that lies in the face of it.
  const face = (y: number) => deep * (1.02 - (0.24 * (y - 1.2)) / 11.3);
  const [low, top] = whole ? [high - 5.6, high - 2.1] : [2.2, 4];
  const leaf = [0, 0.7, 1, 0.8, 0].map((much, n) => [low + ((top - low) * n) / 4, much] as const);
  for (let n = 1; n < leaf.length; n++) {
    const [a, b] = [leaf[n - 1], leaf[n]];
    if (!a || !b) continue;
    const corner = ([y, much]: readonly [number, number], side: 1 | -1) =>
      at(y, face(y) + 0.05, side * (0.03 + 0.26 * much));
    lights.outward(
      [corner(a, -1), corner(a, 1), corner(b, 1), corner(b, -1)],
      at((a[0] + b[0]) / 2, 0, 0),
      0xbfe9ff,
      1,
      true,
    );
  }
}

/** All that is left of the road. */
export function layRoad(m: Mason, lights: Mason) {
  for (const post of posts) layPost(m, lights, post);
}
