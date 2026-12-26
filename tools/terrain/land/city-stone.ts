import type { Vec2 } from '../../../src/contracts';
import {
  archive,
  backWay,
  cistern,
  cisternWay,
  COURT,
  courtEdge,
  crest,
  incline,
  poolCourt,
  quay,
  ROOF,
  roofEdge,
  undercroft,
  viaduct,
  ways,
  type Way,
} from '../../../src/world/city/plan';
import { clamp, smooth } from '../noise';
import { outline } from '../outline';

/** Where the dressed stone of the city meets its rock, and how much of that rock is free to wear. */

const { min, max, abs, hypot } = Math;

/** The nearest point of a way: how far off it is, and its level there. */
export function along({ at }: Pick<Way, 'at'>, x: number, z: number): [away: number, y: number] {
  let away = Infinity;
  let level = 0;
  for (let i = 1; i < at.length; i++) {
    const [ax, ay, az] = at[i - 1] ?? [0, 0, 0];
    const [bx, by, bz] = at[i] ?? [0, 0, 0];
    const dx = bx - ax,
      dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const off = hypot(x - ax - t * dx, z - az - t * dz);
    if (off < away) {
      away = off;
      level = ay + (by - ay) * t;
    }
  }
  return [away, level];
}
/** Metres outside a rectangle, below zero in it. */
export const box = ([x0, z0]: Vec2, [x1, z1]: Vec2, x: number, z: number) =>
  max(x0 - x, x - x1, z0 - z, z - z1);

/** Metres from what the city has cut into its rock or stands on. */
function toStone(x: number, z: number): number {
  let off = box(archive.min, archive.max, x, z);
  off = min(off, box(poolCourt.min, poolCourt.max, x, z));
  off = min(off, max(abs(x - quay.at[0]), abs(z - quay.at[2])) - quay.half);
  off = min(off, hypot(x - cistern.at[0], z - cistern.at[2]) - cistern.half);
  for (const way of [undercroft, backWay, archive.way, cisternWay, ...ways])
    off = min(off, along(way, x, z)[0] - way.half);
  if (x > 250 && x < incline.head[0] + 4)
    off = min(off, abs(z - incline.foot[2]) - incline.half - 0.6);
  for (const { at, r } of Object.values(crest)) off = min(off, hypot(x - at[0], z - at[2]) - r);
  return off;
}

/** Dressed stone lines these places, so the rock behind it stays where the survey put it. */
export const bare = (x: number, z: number): number => -(1 - smooth(toStone(x, z), 1.5, 6));

/** Metres out from a wall in which the rim over it still carries paving. */
const RIM = 14;

/** How far the cliffs of the island have worn into beds of their own, 0 to 1. */
export function wornCliff(x: number, y: number, z: number): number {
  if (y < -3.5 || x < 156 || x > 404 || z < -70 || z > 262) return 0;
  const inside = min(x - 156, 404 - x, z + 70, 262 - z);
  let free = smooth(inside, 0, 8) * smooth(y, -3.5, -0.5);
  // Both ends of the bridge stand on rock.
  free *= smooth(
    box([viaduct.from - 3, viaduct.z - 8], [viaduct.to + 4, viaduct.z + 10], x, z),
    2,
    7,
  );
  if (free <= 0) return 0;
  for (const [edge, level] of [
    [courtEdge, COURT],
    [roofEdge, ROOF],
  ] as const)
    if (y > level - 6 && y < level + 3 && abs(outline(edge, x, z)) < RIM)
      free *= 1 - smooth(y, level - 6, level - 2.5);
  return free <= 0 ? 0 : free * smooth(toStone(x, z), 3, 8);
}
