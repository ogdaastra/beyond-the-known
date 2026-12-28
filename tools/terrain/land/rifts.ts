import type { Room } from '../../../src/world/deep/halls';
import { clamp, mix, noise, roll, smooth } from '../noise';
import { smax, type P2, type Paint, type Piece } from '../shapes';
import { curve, type Grain } from './sounding-rock';

/**
 * What crevasses and halls under the sea bed are cut with. `caves.ts` says where they are.
 */

const { abs, exp, hypot, max, min } = Math;

/** Remembers what a column of ground is like, because the carver comes back for each metre up. */
export function remember<T>(of: (x: number, z: number) => T): (x: number, z: number) => T {
  const known = new Map<number, T>();
  return (x, z) => {
    if (!Number.isInteger(x) || !Number.isInteger(z)) return of(x, z);
    const key = (z + 2048) * 4096 + x + 2048;
    let value = known.get(key);
    if (value === undefined) known.set(key, (value = of(x, z)));
    return value;
  };
}

interface Cut {
  readonly own: Grain;
  /** How much of the grain shows. */
  readonly much?: number;
  readonly k?: number;
  readonly paint?: Paint;
}

/** Rooms that run into each other, all of a piece, under a roof that comes down to the walls. */
export function cavern(
  rooms: readonly Room[],
  {
    own,
    much = 1,
    k = 3,
    seed,
    wander = 1,
    bench = 0,
    thresholds = [],
  }: Cut & {
    readonly seed: number;
    /** How far its walls stray from round. */
    readonly wander?: number;
    /** Metres that a part of its floor lies higher than the rest, as one step. */
    readonly bench?: number;
    /** Where somebody comes in, so there is no step for 20 m round these. */
    readonly thresholds?: readonly P2[];
  },
): Piece {
  const column = remember((x, z) => {
    let [wall, all, low, high, wide] = [Infinity, 0, 0, 0, 0];
    for (const [rx, rz, r, floor, roof] of rooms) {
      const d = hypot(x - rx, z - rz) - r;
      const h = max(26 - abs(wall - d), 0) / 26;
      wall = min(wall, d) - (wall === Infinity ? 0 : h * h * 6.5);
      // The nearest of them says most about how high it is.
      const share = exp(-(d + r * 0.4) / 11);
      all += share;
      low += share * floor;
      high += share * roof;
      wide += share * r;
    }
    [low, high, wide] = [low / all, high / all, wide / all];
    const size = clamp(wide / 40, 0.45, 1.2);
    const side =
      wall +
      size * wander * (6 * noise(x / 43, seed, z / 43) + 2.4 * noise(x / 18, seed + 1, z / 18));
    const inside = max(0, -side);
    const near = min(...thresholds.map(([tx, tz]) => hypot(x - tx, z - tz)));
    const step = smooth(
      noise(x / 41, seed + 5, z / 41) + 0.1 * noise(x / 9, seed, z / 9),
      0.06,
      0.2,
    );
    // Silt lies against the walls, and in long low swells in the middle.
    const bed =
      low +
      3 * noise(x / 33, 60, z / 33) +
      1.2 * noise(x / 12, 60, z / 12) +
      bench * step * smooth(near, 10, 20) +
      9 * size * clamp(1 - inside / (18 * size)) ** 2;
    const arch = 1 - (1 - min(1, inside / (0.85 * wide))) ** 2.2;
    const top =
      mix(low + 0.24 * (high - low), high, arch) + 5 * size * noise(x / 39, seed + 2, z / 39);
    return { side, bed, top };
  });
  const each = (of: (room: Room) => number) => rooms.map(of);
  return {
    add: false,
    k,
    box: [
      min(...each(([x, , r]) => x - r)) - 14,
      min(...each(([, , , floor]) => floor)) - 8,
      min(...each(([, z, r]) => z - r)) - 14,
      max(...each(([x, , r]) => x + r)) + 14,
      max(...each(([, , , , roof]) => roof)) + 10,
      max(...each(([, z, r]) => z + r)) + 14,
    ],
    d(x, y, z) {
      const { side, bed, top } = column(x, z);
      // Far off, only the sign matters.
      if (side > 10) return side;
      let rock = smax(side, (y - top) * 0.7, 9);
      if (abs(rock) < 7) rock += much * own(x, y, z);
      return smax(rock, (bed - y) * 0.9, 2.4);
    },
  };
}

/**
 * What drops of water built before the sea was here: one that hangs from the roof and one that stands
 * under it. If `joined`, they met a long time ago, and it is a column.
 */
export function dripstone(
  [x0, z0]: P2,
  r: number,
  [floor, roof]: readonly [number, number],
  joined: boolean,
): Piece {
  const tall = roof - floor;
  const wide = r * 2 + 4;
  const [hangs, stands] = joined ? [0.62, 0.62] : [0.3 + 0.2 * roll(x0, z0, 1), 0.24];
  return {
    add: true,
    k: 3.5,
    paint: 'rock',
    box: [x0 - wide, floor - 6, z0 - wide, x0 + wide, roof + 8, z0 + wide],
    d(x, y, z) {
      const [dx, dz] = [x - x0, z - z0];
      const off = hypot(dx, dz);
      // Every drop ran down the same way as the one before it, so it is fluted all along.
      const flute = 1 + 0.16 * noise(dx / 2.6 + x0, y / 38, dz / 2.6) + 0.1 * noise(x0, y / 5, z0);
      const down = (y - (roof - hangs * tall)) / (hangs * tall),
        up = (floor + stands * tall - y) / (stands * tall);
      const share = max(down, up);
      // Both are blunt, and wide where they grow out of the rock.
      const own = share <= 0 ? share * 6 : r * flute * (0.24 + 0.42 * share + 0.6 * share ** 4);
      const d = (off - own) * 0.6;
      return max(d, floor - 6 - y, y - roof - 8);
    },
  };
}

/** A point along a crevasse: half as wide as it is at the top and at the bottom, and its floor. */
export type Tear = readonly [x: number, z: number, top: number, low: number, floor: number];

/**
 * A crevasse. The two sides fit each other, because they were one: where the left one stands out the
 * right one goes in. It has a waist, so that whoever looks down from the edge does not see all of it,
 * and its edges are worn round.
 */
export function crevasse(
  points: readonly Tear[],
  bed: (x: number, z: number) => number,
  { own, much = 0.8, seed, lip = 7 }: Cut & { readonly seed: number; readonly lip?: number },
): Piece {
  const line = curve(
    points.map(([x, z, top, low, floor]) => [x, 0, z, top, low, floor]),
    5,
  );
  const wide = max(...points.map(([, , top, low]) => max(top, low))) + 12;
  const level = remember(bed);
  const near = remember((x, z) => {
    // It wanders, both sides alike.
    const u = x + 7 * noise(x / 41, seed, z / 41) + 2.2 * noise(x / 15, seed + 1, z / 15),
      v = z + 7 * noise(x / 41, seed + 2, z / 41) + 2.2 * noise(x / 15, seed + 3, z / 15);
    let [least, off, top, low, floor] = [Infinity, 0, 0, 0, 0];
    for (let i = 1; i < line.length; i++) {
      const [ax = 0, , az = 0, at = 0, al = 0, af = 0] = line[i - 1] ?? [];
      const [bx = 0, , bz = 0, bt = 0, bl = 0, bf = 0] = line[i] ?? [];
      const [dx, dz] = [bx - ax, bz - az];
      const t = clamp(((u - ax) * dx + (v - az) * dz) / (dx * dx + dz * dz || 1));
      const d = hypot(u - ax - t * dx, v - az - t * dz);
      const here = mix(at, bt, t);
      if (d - here >= least) continue;
      least = d - here;
      [off, top, low, floor] = [d, here, mix(al, bl, t), mix(af, bf, t)];
    }
    return { off, top, low, floor, bed: level(x, z) };
  });
  const xs = points.map(([x]) => x),
    zs = points.map(([, z]) => z),
    lows = points.map(([, , , , floor]) => floor);
  return {
    add: false,
    k: 2.5,
    box: [
      min(...xs) - wide,
      min(...lows) - 5,
      min(...zs) - wide,
      max(...xs) + wide,
      8,
      max(...zs) + wide,
    ],
    d(x, y, z) {
      const { off, top, low, floor, bed: over } = near(x, z);
      // 0 at the floor and 1 at the sea bed.
      const up = clamp((y - floor) / max(6, over - floor));
      const waist = min(top, low) * 0.82;
      const half =
        up > 0.55 ? mix(waist, top, smooth(up, 0.55, 1)) : mix(low, waist, smooth(up, 0, 0.55));
      let side = off - half - lip * smooth(y - over, -lip * 1.6, lip * 0.6) ** 2;
      if (abs(side) < 7) side += much * own(x, y, z) * (1 - 0.8 * smooth(y - over, -6, 2));
      return smax(side * 0.95, floor + 1.6 * noise(x / 19, seed + 4, z / 19) - y, 3);
    },
  };
}

/** Rock that was left standing in a hall, from the floor to the roof, thin at the waist. */
export function pillar(
  [x0, z0]: P2,
  r: number,
  [floor, roof]: readonly [number, number],
  { own, much = 1 }: Cut,
): Piece {
  const [low, high] = [floor - 8, roof + 10];
  const wide = r * 3.4 + 5;
  const turn = 6.28 * roll(x0, z0, 5);
  return {
    add: true,
    k: 6,
    paint: 'rock',
    box: [x0 - wide, low, z0 - wide, x0 + wide, high, z0 + wide],
    d(x, y, z) {
      const t = (2 * (y - floor)) / (roof - floor) - 1.1;
      const lean = 0.09 * r * t;
      const off = hypot(x - x0 - lean * Math.cos(turn), z - z0 - lean * Math.sin(turn));
      // It runs out into the floor and the roof, and is thicker on one side than on the other.
      const at =
        r *
        (0.85 + min(2.2, 0.5 * t * t + 0.8 * t ** 6)) *
        (1 + 0.4 * noise((x - x0) / 14 + x0, y / 60, (z - z0) / 14));
      let d = (off - at) * 0.7;
      // The beds hardly show in it: it is only as old as the hall, and water has gone round it.
      if (abs(d) < 6) d -= 0.3 * much * own(x, y, z);
      return max(d, low - y, y - high);
    },
  };
}
