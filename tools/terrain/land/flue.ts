import {
  across,
  clefts,
  field,
  FLOOR,
  inCleft,
  limb,
  polished,
  wall,
} from '../../../src/core/flue';
import { clamp, mix, noise, roll, rough, smooth } from '../noise';
import { boulder, smax, type P3, type Piece } from '../shapes';
import { bedAt, bedding, beds, slab, tube, way, worn, type Grain } from './sounding-rock';

/**
 * The crack in the bed of the western deep. All of it is one kind of rock, in great leaning beds. The
 * hard ones stand out as sills, and what has come off them lies on the next one down or is stuck
 * where the walls come together. Low down the same beds have been rubbed until nothing stands out.
 */

const { abs, cos, floor, max, min, sin } = Math;

/** No tile can be more than 512 m from top to bottom, so there are two of them, cut here. */
export const CUT = -500;
/** Metres that its surface may stray. A lamp comes close to all of it. */
export const LOOSE = 0.085;

/** Joints that go straight down through the beds, and part each into blocks as long as a bus. */
const LONG = 11;
function blocks(x: number, y: number, z: number): number {
  const { turn, x: mx, z: mz } = across(y);
  const { n, part, thick } = bedAt(bedding(x, y, z));
  const bent = 2.2 * noise(x / 23, 275, z / 23);
  const u = ((x - mx) * cos(turn) + (z - mz) * sin(turn) + bent) / LONG + 0.37 * n;
  const side = (z - mz) * cos(turn) - (x - mx) * sin(turn) > 0 ? 1 : 2;
  const own = (m: number) => {
    const v = roll(n, m, side);
    // A few are gone altogether, and leave a hole with a roof on it.
    return v < 0.14 ? -4.2 : 3.4 * v - 1.9;
  };
  const m = floor(u);
  const [from, to] = [(u - m) * LONG, (m + 1 - u) * LONG];
  let out = own(m);
  if (from < 0.7) out = mix(own(m - 1), out, 0.5 + 0.5 * smooth(from, 0, 0.7));
  else if (to < 0.7) out = mix(own(m + 1), out, 0.5 + 0.5 * smooth(to, 0, 0.7));
  // Every joint has opened a little, and so has every bed.
  const seam = min(from, to, part, thick - part);
  return out - 0.8 * (1 - smooth(seam, 0.2, 1.1));
}
const grain: Grain = (x, y, z) => {
  const smoothed = polished(y);
  const wide = 3.2 * noise(x / 33, y / 52, z / 33);
  const broken = smoothed < 1 ? blocks(x, y, z) + 0.35 * beds(x, y, z) : 0;
  const rubbed = smoothed > 0 ? 1.7 * worn(x, y, z) + 1.4 * noise(x / 12, y / 30, z / 12) : 0;
  return wide + mix(broken, rubbed, smoothed);
};

/** A hard bed that stands out of one of the long walls. Under its edge it goes back quickly. */
interface Sill {
  /** Level of its top, metres along the trench from the middle, half its length, and how far out. */
  readonly y: number;
  readonly along: number;
  readonly half: number;
  readonly out: number;
  readonly side: 1 | -1;
  readonly thick: number;
}
const sills: readonly Sill[] = [
  { y: -118, along: 14, half: 15, out: 5, side: -1, thick: 7 },
  { y: -176, along: -16, half: 13, out: 4, side: 1, thick: 6 },
  { y: -268, along: 7, half: 17, out: 6, side: 1, thick: 9 },
  { y: -318, along: -17, half: 14, out: 7, side: -1, thick: 8 },
  { y: -448, along: 15, half: 11, out: 4, side: 1, thick: 6 },
  { y: -512, along: -8, half: 18, out: 7, side: -1, thick: 9 },
  { y: -572, along: 22, half: 14, out: 9, side: 1, thick: 9 },
];
function sill({ y: top, along, half, out, side, thick }: Sill): Piece {
  const { x, z, turn, broad } = across(top);
  const [c, s] = [cos(turn), sin(turn)];
  const [mx, mz] = [x + along * c, z + along * s];
  const wide = half + broad + 12;
  // Its top lies as the beds do, level with them where it stands out.
  const lie = bedding(mx, top, mz);
  return {
    add: true,
    k: 2.6,
    paint: 'rock',
    box: [mx - wide, top - thick - 10, mz - wide, mx + wide, top + 5, mz + wide],
    d(px, y, pz) {
      const u = (px - x) * c + (pz - z) * s - along,
        v = side * ((pz - z) * c - (px - x) * s);
      if (v < 0) return max(4, -v);
      const up = bedding(px, y, pz) - lie;
      const end = clamp(1 - (u / (half + 3 * noise(px / 9, 271, pz / 9))) ** 2);
      const deep = clamp(-up / thick);
      const reach =
        out * end ** 0.5 * (1 - 0.75 * deep ** 1.6) + 0.9 * noise(px / 6, y / 5, pz / 6);
      // Past its ends there is only the wall that is there anyway.
      const side_ = -reach - wall(px, y, pz);
      return smax(smax(side_, up + 0.25 * noise(px / 5, 272, pz / 5), 1.6), -thick - up, 2);
    },
  };
}

/** Pieces of the beds that came down and never got further than this. */
const stuck: readonly {
  readonly y: number;
  readonly along: number;
  readonly size: P3;
  readonly turn: number;
  readonly tilt: number;
}[] = [
  { y: -146, along: 19, size: [15, 4.6, 6], turn: 1.25, tilt: 0.3 },
  { y: -404, along: 14.5, size: [12, 5.5, 5], turn: 1.7, tilt: -0.35 },
  { y: -418, along: -15, size: [11, 3.6, 4], turn: 1.4, tilt: 0.5 },
  { y: -628, along: 20, size: [14, 6, 6.5], turn: 1.6, tilt: 0.22 },
];

/** For what has been rubbed on every side, and was never even. */
const lumps: Grain = (x, y, z) => 1.8 * noise(x / 6.5, y / 9, z / 6.5) + worn(x, y, z);

export function pieces(): Piece[] {
  const crack: Piece = {
    add: false,
    k: 3,
    box: [field.minX + 8, FLOOR - 14, field.minZ + 8, field.maxX - 8, -16, field.maxZ - 8],
    d(x, y, z) {
      let d = wall(x, y, z);
      if (d > 12) return d;
      if (abs(d) < 9) d += 0.85 * grain(x, y, z);
      // Ooze, a little higher against the walls, with what has rained down in the middle of it.
      const bed =
        FLOOR +
        1.4 * noise(x / 21, 273, z / 21) +
        7 * smooth(d, -15, -1) ** 2 +
        0.3 * noise(x / 5, 274, z / 5);
      return smax(d, bed - y, 3);
    },
  };
  const blocks = stuck.map(({ y, along, size, turn, tilt }) => {
    const at = across(y);
    return slab(
      [at.x + along * cos(at.turn), y, at.z + along * sin(at.turn)],
      size,
      at.turn + turn,
      tilt,
    );
  });
  const hollows = clefts.map((cleft) => {
    const { half, high, deep } = cleft;
    const at = (into: number, h: number, up: number): number[] => [...inCleft(cleft, into), h, up];
    // Where a block fell out and the roof has come down after it. No two sides of it are alike.
    const torn: Grain = (x, y, z) =>
      2.6 * noise(x / 7, y / 6, z / 7) + 0.8 * rough(x / 5, y / 3, z / 5);
    return way(
      [at(-7, half * 1.5, high * 0.8), at(1, half * 1.35, high * 0.9), at(deep, half, high * 0.62)],
      { k: 1.4, grain: torn, much: 0.9 },
    );
  });
  // What has come off the sills lies on them, and round the foot of the walls.
  const fallen: Piece[] = sills.flatMap(({ y, along, half, side, out }, n) => {
    const { x, z, turn, long, broad } = across(y);
    return [-0.55, 0.1, 0.6].map((t, i) => {
      const u = along + half * t;
      const v = side * (broad * (1 - min(0.95, abs(u) / long) ** 2.8) ** (1 / 2.8) - out * 0.35);
      const r = 0.9 + 1.3 * abs(noise(n * 3.7 + i, 5, 9));
      return boulder(
        [x + u * cos(turn) - v * sin(turn), y + 0.3, z + u * sin(turn) + v * cos(turn)],
        r,
        n * 10 + i,
      );
    });
  });
  const floor: Piece[] = (
    [
      [-604, 214, 4.2],
      [-596, 220, 2.6],
      [-552, 168, 3.8],
      [-546, 175, 2.2],
      [-566, 160, 2.8],
      [-610, 186, 3],
      [-548, 214, 3.4],
    ] as const
  ).map(([x, z, r]) => boulder([x, FLOOR + 0.3 * r, z], r, x + z));
  return [
    crack,
    ...sills.map(sill),
    ...blocks,
    ...hollows,
    // A step before the cave in the cape, which comes out right over the edge.
    boulder([-558.5, -58.6, 183.5], 3.7, 41),
    tube([...limb], { add: true, k: 4, grain: lumps, much: 0.8, paint: 'rock' }),
    ...fallen,
    ...floor,
  ];
}

/** The lowest level that a square of the chart has to reach down to for it, or null. */
export const footOf = (x0: number, z0: number): number | null =>
  x0 === field.minX && z0 === field.minZ ? FLOOR - 18 : null;
