import type { Reach, Vec3 } from '../../contracts';
import { links, type Link } from '../ledges/plan';
import { gapTo, type Shaped } from '../patches';

/**
 * The sea near the shore, place by place. The land is shaped and painted by these numbers, and the
 * game takes from them what grows there and what the water looks like. Each place has one cause, and
 * its ground, its colours and whatever lives on it follow from that.
 */
export const shallows = [
  {
    // Sand and mud that the river brought down before the sea came in, deep enough for tall weed.
    id: 'forest',
    patches: [
      [16, -48, 24],
      [30, -78, 26],
      [10, -104, 24],
      [46, -112, 20],
      [-4, -80, 16],
    ],
  },
  {
    // Shell and reef built up in steps, on the warm side of the cape.
    id: 'garden',
    patches: [
      [-80, -44, 17],
      [-84, -72, 20],
      [-82, -102, 22],
    ],
  },
  {
    // The same hard beds as in the cape, broken down to fins, with gaps to swim through.
    id: 'narrows',
    patches: [
      [-136, -134, 26],
      [-120, -166, 28],
      [-172, -142, 30],
      [-206, -140, 24],
      [-164, -166, 24],
    ],
  },
  {
    // Hot water comes up along the crack that the round hole opened in.
    id: 'springs',
    patches: [
      [-124, -232, 28],
      [-164, -238, 32],
      [-200, -226, 28],
      [-178, -206, 20],
    ],
  },
  {
    // Soft ground out of the swell behind the sea cliffs, where something large has room to stand.
    id: 'canopy',
    patches: [
      [-286, -128, 28],
      [-322, -124, 32],
      [-366, -134, 34],
      [-404, -112, 28],
      [-324, -168, 24],
    ],
  },
  {
    // Low tables of old mud with lanes between them, and red weed over all of it.
    id: 'tables',
    patches: [
      [-300, -226, 26],
      [-350, -216, 32],
      [-400, -228, 34],
      [-396, -186, 24],
      [-430, -200, 26],
    ],
  },
  {
    // Fine pale sand that the current carries round the bank and lets go of.
    id: 'dunes',
    patches: [
      [148, -148, 26],
      [152, -196, 32],
      [190, -186, 34],
      [204, -226, 34],
      [150, -236, 30],
      [226, -156, 26],
    ],
  },
  {
    // The floor of the strait came up molten and cooled into columns.
    id: 'columns',
    patches: [
      [152, -82, 16],
      [153, -44, 14],
      [154, -6, 13],
      [154, 36, 13],
      [156, 80, 13],
      [158, 128, 14],
      [158, 176, 14],
    ],
  },
  {
    // Water full of lime ran off the land here, and built basins with rims, each below the last.
    id: 'basins',
    patches: [
      [428, 52, 28],
      [462, 86, 36],
      [448, 136, 32],
      [500, 124, 32],
      [470, 180, 32],
      [436, 206, 24],
    ],
  },
  {
    // Old reef worn down to ridges that all run the way the swell does, with deep gullies between.
    id: 'gullies',
    patches: [
      [424, -62, 26],
      [456, -92, 32],
      [500, -72, 28],
      [430, -112, 24],
    ],
  },
] as const satisfies readonly {
  readonly id: string;
  readonly patches: readonly (readonly [x: number, z: number, r: number])[];
}[];
export type Shallow = (typeof shallows)[number]['id'];

const endless: Shaped['bounds'] = { min: [-768, -400, -768], max: [768, 400, 768] };
const shapes = shallows.map(({ id, patches }) => {
  const reach = (side: 0 | 1, way: -1 | 1) =>
    way * Math.max(...patches.map((patch) => way * patch[side] + patch[2]));
  return {
    id,
    bounds: endless,
    patches: patches.map(([x, z, r]): [number, number, number] => [x, z, r]),
    box: [reach(0, -1), reach(1, -1), reach(0, 1), reach(1, 1)] as const,
  };
});
/** Metres past the last patch within which anything asks about a place. */
const ROUND = 70;

/** Metres to the edge of each place that is near here, below zero inside it. */
export function gapsAt(x: number, z: number): readonly (readonly [Shallow, number])[] {
  const out: [Shallow, number][] = [];
  for (const shape of shapes) {
    const [x0, z0, x1, z1] = shape.box;
    if (x < x0 - ROUND || x > x1 + ROUND || z < z0 - ROUND || z > z1 + ROUND) continue;
    out.push([shape.id, gapTo(shape, x, z)]);
  }
  return out;
}

const ease = (t: number) => t * t * (3 - 2 * t);
/**
 * How much of a point belongs to each place, from 0 to 1 and never more than 1 together. `soft` is
 * half of the metres over which one becomes the next.
 */
export function sharesAt(
  x: number,
  z: number,
  soft: number,
): readonly (readonly [Shallow, number])[] {
  const all = gapsAt(x, z)
    .map(([id, gap]) => [id, ease(Math.min(1, Math.max(0, (soft - gap) / (2 * soft))))] as const)
    .filter(([, share]) => share > 0);
  const sum = all.reduce((total, [, share]) => total + share, 0);
  return sum > 1 ? all.map(([id, share]) => [id, share / sum] as const) : all;
}

const NONE: readonly Reach[] = [];
/** Whose water somebody is in. It goes up to the waves and a little way down the slope. */
export function reachesAt([x, y, z]: Vec3): readonly Reach[] {
  const wet = ease(Math.min(1, Math.max(0, (-y - 1) / 13)));
  const over = wet * (1 - ease(Math.min(1, Math.max(0, (-y - 44) / 18))));
  if (over <= 0) return NONE;
  const all = sharesAt(x, z, 16);
  return all.length ? all.map(([place, share]) => ({ place, weight: share * over })) : NONE;
}

/** Every cave from one of these places to the next, as `[x, floor, z, width, height]` all along it. */
export const burrowed: Readonly<Record<string, Link>> = {
  forest_heart: {
    rock: 'sand',
    points: [
      [8, -25, -70, 5.5, 7.5],
      [-6, -25, -66, 4.5, 6.5],
      [-15, -24.5, -56, 4.5, 6.5],
      [-28, -25, -48, 5, 7],
    ],
  },
  heart_garden: {
    rock: 'sand',
    points: [
      [-42, -25, -52, 5, 7],
      [-54, -23.5, -50, 4, 6.2],
      [-62, -21, -58, 4.5, 6.5],
      [-74, -18, -60, 5.5, 7.5],
    ],
  },
  heart_beach: {
    rock: 'sand',
    points: [
      [-27, -24, -40, 4.5, 6.5],
      [-20, -21, -30, 4, 6],
      [-24, -17, -20, 4, 6],
    ],
  },
  // Under the cape, below everything that the old ones dug there.
  garden_narrows: {
    rock: 'beds',
    points: [
      [-82, -19, -72, 5.5, 7.5],
      [-97, -23, -68, 4.4, 6.6],
      [-114, -25, -57, 4.2, 6],
      [-132, -26, -56, 5, 7],
      [-146, -26, -68, 4.2, 6.4],
      [-147, -26.5, -84, 4, 6.2],
      [-158, -26.5, -96, 4.6, 7],
      [-164, -26, -112, 6, 8],
    ],
  },
  cape_west: {
    rock: 'beds',
    points: [
      [-140, -26, -58, 5, 7],
      [-157, -25, -44, 4, 6],
      [-176, -24, -42, 4.6, 7],
      [-190, -23.5, -56, 4, 6.2],
      [-204, -22.5, -72, 4.4, 6.6],
      [-218, -20, -94, 6, 8],
    ],
  },
  forest_burrow: {
    rock: 'sand',
    points: [
      [52, -25, -118, 6, 8],
      [66, -25.5, -127, 4.6, 7],
      [78, -26.5, -139, 4.6, 7],
      [90, -27, -143, 5.5, 8],
    ],
  },
  burrow_dunes: {
    rock: 'sand',
    points: [
      [98, -27, -146, 5.5, 8],
      [112, -26, -141, 4.4, 6.8],
      [124, -25, -148, 4.8, 7.2],
      [140, -24, -152, 6, 8],
    ],
  },
  narrows_ring: {
    rock: 'beds',
    points: [
      [-212, -28, -158, 6, 8],
      [-222, -31, -168, 4.8, 7],
      [-232, -35, -178, 4.8, 7],
      [-242, -38, -186, 6, 8],
    ],
  },
  ring_canopy: {
    rock: 'beds',
    points: [
      [-256, -38, -188, 6, 8],
      [-270, -35, -180, 4.8, 7],
      [-280, -30.5, -168, 4.8, 7],
      [-290, -27, -154, 6, 8],
    ],
  },
  ring_springs: {
    rock: 'beds',
    points: [
      [-240, -38.5, -206, 5.5, 7.5],
      [-232, -39.5, -218, 4.6, 7],
      [-218, -39, -226, 6, 8],
    ],
  },
  canopy_tables: {
    rock: 'sand',
    points: [
      [-312, -25.5, -122, 6, 8],
      [-327, -34, -131, 4.4, 6.2],
      [-344, -39, -128, 4.4, 5.6],
      [-359, -40, -139, 5, 6],
      [-352, -40, -154, 4.2, 5.6],
      [-364, -38.5, -166, 4.6, 6],
      [-374, -36, -180, 6, 8],
    ],
  },
  basins_east: {
    rock: 'sand',
    points: [
      [496, -33, 124, 6, 8],
      [512, -36, 110, 4.8, 7],
      [530, -38, 94, 5, 7.5],
      [540, -38, 70, 4.8, 7],
      [528, -36, 46, 5, 7.5],
      [532, -34, 20, 4.8, 7],
      [523, -32.5, -4, 5, 7],
    ],
  },
};

/** Those, and the ones further down, in the slope to the deep. */
export const trails: Readonly<Record<string, Link>> = { ...burrowed, ...links };

const stretches = Object.values(trails).flatMap(({ points }) =>
  points.slice(1).map((to, i) => [points[i] ?? to, to] as const),
);
/** Metres past a cave within which anything asks about it. */
const NEAR = 24;
/** Metres across the ground to the middle of the nearest cave, and endless far from all of them. */
export function toTrail(x: number, z: number): number {
  let least = Infinity;
  for (const [[ax, , az], [bx, , bz]] of stretches) {
    if (Math.min(ax, bx) - x > NEAR || x - Math.max(ax, bx) > NEAR) continue;
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    least = Math.min(least, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return least;
}
