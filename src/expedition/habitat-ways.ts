import { spin, type Port, type Rect, type Shape } from './habitat-shapes';

/** Something on the floor of a room, in the frame of that room. */
export interface Standing {
  readonly x: number;
  readonly z: number;
  readonly angle: number;
  readonly foot: Rect;
}

/** Half the width of somebody who walks past, with a little to spare. */
const GIRTH = 0.36;
const STEP = 0.1;
/** Metres from the edge of a room to the face of its walls, where its shape does not say. */
const WALL = 0.28;
/** How far into a room somebody has come who is through its doorway. */
const THROUGH = 0.75;

/** Can somebody walk between all of these doorways, and from where they are to each of them? */
export function passable(
  { inside, cut = Infinity, wall = WALL, ledge, door, berth }: Shape,
  things: readonly Standing[],
  doors: readonly Port[],
  from: readonly [number, number],
): boolean {
  if (!inside) return true;
  const free = (x: number, z: number) =>
    things.every(({ x: tx, z: tz, angle, foot }) => {
      const [bx, bz] = spin(x - tx, z - tz, -angle);
      const gapX = Math.max(foot.x0 - bx, 0, bx - foot.x1);
      const gapZ = Math.max(foot.z0 - bz, 0, bz - foot.z1);
      return Math.hypot(gapX, gapZ) >= GIRTH;
    });
  const margin = wall + GIRTH - 0.02;
  const within = (x: number, z: number) =>
    x >= inside.x0 + margin &&
    x <= (ledge?.x0 ?? inside.x1 - wall) - GIRTH + 0.02 &&
    z >= inside.z0 + margin &&
    z <= inside.z1 - margin &&
    Math.abs(x) + Math.abs(z) <= cut - 0.25 - GIRTH;
  const goals: [number, number][] = [];
  for (const { x, z } of doors) {
    const far = Math.hypot(x, z);
    // Nothing may stand in the doorway itself.
    for (let back = 0; back <= THROUGH; back += 0.15)
      if (!free(x * (1 - back / far), z * (1 - back / far))) return false;
    goals.push([x * (1 - THROUGH / far), z * (1 - THROUGH / far)]);
  }
  // The hatch of a dock, and the seat in a window.
  if (berth ?? door) goals.push([inside.x1 - margin, 0]);
  if (ledge) goals.push([ledge.x0 - GIRTH, 0]);

  const cell = (value: number) => Math.round(value / STEP);
  const name = (i: number, j: number) => i * 1000 + j;
  const open = (i: number, j: number) => within(i * STEP, j * STEP) && free(i * STEP, j * STEP);
  /** The nearest place to stand, within a step or so of a point. */
  const near = ([x, z]: readonly [number, number]): readonly [number, number] | null => {
    let best: readonly [number, number] | null = null;
    let least = 0.45;
    for (let i = cell(x) - 4; i <= cell(x) + 4; i++)
      for (let j = cell(z) - 4; j <= cell(z) + 4; j++) {
        const far = Math.hypot(i * STEP - x, j * STEP - z);
        if (far >= least || !open(i, j)) continue;
        least = far;
        best = [i, j];
      }
    return best;
  };
  const start = near(from);
  const ends = goals.map(near);
  if (ends.includes(null)) return false;
  const first = start ?? ends[0];
  if (!first) return true;
  const seen = new Set([name(...first)]);
  const queue = [first];
  for (const [i, j] of queue)
    for (const [ni, nj] of [
      [i + 1, j],
      [i - 1, j],
      [i, j + 1],
      [i, j - 1],
    ] as const) {
      if (seen.has(name(ni, nj)) || !open(ni, nj)) continue;
      seen.add(name(ni, nj));
      queue.push([ni, nj]);
    }
  return ends.every((end) => end && seen.has(name(...end)));
}
