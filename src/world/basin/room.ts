import type { Vec2, Vec3 } from '../../contracts';
import { among, corner, laid, pieces, type Gap, type Row } from '../city/laid';
import type { Mason } from '../city/mason';
import { beside, track, voussoirs, type Outline } from '../city/voussoirs';
import type { Room } from './plan';
import { old, pick } from './stone';

const { cos, exp, floor, hypot, max, min, PI, sin, sqrt } = Math;

export type Side = 'north' | 'east' | 'south' | 'west';

/** An opening in a wall: which wall, how far along it from and to, and between which levels. */
export interface Door extends Gap {
  readonly in: Side;
}

/** The stones stand this far into the room. */
const STAND = 0.12;

/** A point on a side of a room: along it east or south, how high, and how far into the room. */
export const onto =
  ({ min, max }: Room, side: Side) =>
  (u: number, y: number, into: number): Vec3 =>
    side === 'north'
      ? [u, y, min[2] + into]
      : side === 'south'
        ? [u, y, max[2] - into]
        : side === 'west'
          ? [min[0] + into, y, u]
          : [max[0] - into, y, u];

/** Once round a room with round corners, from the north-west and by the east. */
function round({ min: low, max: high }: Room, r: number) {
  const [x0, z0, x1, z1] = [low[0], low[2], high[0], high[2]];
  const [w, d, c] = [x1 - x0 - 2 * r, z1 - z0 - 2 * r, (r * PI) / 2];
  /** How far round each side begins, and each corner after it. */
  const starts = { north: 0, east: w + c, south: w + d + 2 * c, west: 2 * w + d + 3 * c };
  const long = 2 * (w + d) + 4 * c;
  const corners: readonly (readonly [Vec2, number])[] = [
    [[x1 - r, z0 + r], w],
    [[x1 - r, z1 - r], w + c + d],
    [[x0 + r, z1 - r], 2 * w + d + 2 * c],
    [[x0 + r, z0 + r], 2 * (w + d) + 3 * c],
  ];
  return {
    long,
    starts,
    /** A point so far round, and so far in from the wall. */
    at(s: number, into: number): Vec2 {
      const i = corners.findIndex(([, from]) => s >= from && s < from + c + 1e-9);
      const corner = r > 0 ? corners[i] : undefined;
      if (corner) {
        const a = -PI / 2 + ((i + (s - corner[1]) / c) * PI) / 2;
        return [corner[0][0] + (r - into) * cos(a), corner[0][1] + (r - into) * sin(a)];
      }
      if (s <= starts.east) return [x0 + r + s, z0 + into];
      if (s <= starts.south) return [x1 - into, z0 + r + s - starts.east];
      if (s <= starts.west) return [x1 - r - (s - starts.south), z1 - into];
      return [x0 + into, z1 - r - (s - starts.west)];
    },
    /** How far round a place along one of the sides is. */
    along: (side: Side, u: number) =>
      side === 'north'
        ? u - x0 - r
        : side === 'east'
          ? starts.east + u - z0 - r
          : side === 'south'
            ? starts.south + x1 - r - u
            : starts.west + z1 - r - u,
    /** Where whatever follows it has to bend. */
    bends: r > 0 ? corners.flatMap(([, from]) => corner(from, c, Math.round(c / 0.75))) : [],
  };
}

/** Out at its foot, and in a hollow curve over to the ceiling. */
export const cove = (tall: number, reach: number) => (up: number) => {
  const t = reach > 0 ? max(0, min(1, (up - (tall - reach)) / reach)) : 0;
  return STAND + 0.17 * exp(-max(0, up) / 0.3) + reach * (1 - sqrt(1 - t * t));
};

/** How the courses of a room go up: low broad ones, then a line of metal, and long ones in the cove. */
export function levels(tall: number, reach: number, line: number): Row[] {
  const list: Row[] = [];
  const add = (from: number, to: number, seed: number) => {
    const many = max(1, Math.round((to - from) / 1.02));
    let at = from;
    const parts = Array.from({ length: many }, (_, i) => 0.7 + 0.6 * pick(i, seed, many));
    const all = parts.reduce((a, b) => a + b, 0);
    parts.forEach((part, i) => {
      const high = i === many - 1 ? to : at + ((to - from) * part) / all;
      list.push({ low: at, high });
      at = high;
    });
  };
  add(0, line, 1);
  list.push({ low: line, high: line + 0.085, line: true, wide: [2.4, 5.2] });
  add(line + 0.085, tall - reach, 2);
  if (reach > 0)
    list.push(
      { low: tall - reach, high: tall - reach * 0.36, bends: 2, wide: [2.2, 3.9] },
      { low: tall - reach * 0.36, high: tall, bends: 2, wide: [2, 3.4] },
    );
  return list;
}

const paints = [0x667680, 0x71818a, 0x7b8a91, 0x6c7b83] as const;
/** Darker towards the foot, where damp stood in it. */
export const course = (row: number, chance: number) =>
  row === 0 ? (chance > 0.5 ? 0x4d5a64 : 0x576570) : (paints[floor(chance * 3.99)] ?? old.slate);

/** The walls of a room: courses that go round its corners, and curve over at the top. */
export function walls(
  m: Mason,
  room: Room,
  {
    turn = 2.4,
    reach = 1.25,
    line = 2.05,
    doors = [],
    sides,
    lost = 0.004,
    seed = 1,
  }: {
    /** How round its corners are. */
    readonly turn?: number;
    readonly reach?: number;
    /** The level over the floor that a line of metal is let in at. */
    readonly line?: number;
    readonly doors?: readonly Door[];
    /** Only these. It has square corners then. */
    readonly sides?: readonly Side[];
    readonly lost?: number;
    readonly seed?: number;
  },
) {
  const r = sides ? 0 : turn;
  const way = round(room, r);
  const low = room.min[1];
  const tall = room.max[1] - low;
  const out = cove(tall, reach);
  const list = levels(tall, reach, line);
  const metal = list.findIndex((row) => row.line);
  const gaps = doors.map((door): Gap => {
    const [a, b] = [way.along(door.in, door.from), way.along(door.in, door.to)];
    return { from: min(a, b), to: max(a, b), low: door.low - low, high: door.high - low };
  });
  const whole: (readonly [number, number])[] = sides
    ? sides.map((side) => {
        const from = way.starts[side];
        const wide = side === 'north' || side === 'south' ? 0 : 2;
        return [from, from + (room.max[wide] - room.min[wide])] as const;
      })
    : [[0, way.long]];
  whole.forEach(([from, to], i) => {
    laid(
      m,
      (s, up, off) => {
        // Where only some sides are built, a corner belongs to the side that ends there.
        const [x, z] = way.at(
          sides ? max(from + 1e-4, min(to - 1e-4, s)) : (s + way.long) % way.long,
          out(up) + off,
        );
        return [x, low + up, z];
      },
      {
        ...{ from, to, rows: list, gaps, lost, seed: seed + i, ring: !sides },
        wide: [1.7, 3.7],
        bends: (a, b) => among(way.bends, a, b),
        colour: (row, chance) =>
          row === metal ? (chance > 0.35 ? old.alloy : old.bright) : course(row, chance),
      },
    );
  });
}

/** Long slabs across the top of a room. */
export function ceiling(m: Mason, { min: low, max: high }: Room, across: boolean) {
  const [w, d] = [high[0] - low[0], high[2] - low[2]];
  const [long, wide] = across ? [d, w] : [w, d];
  const many = Math.round(wide / 1.9);
  laid(
    m,
    (s, up, out) =>
      across ? [low[0] + up, high[1] - out, low[2] + s] : [low[0] + s, high[1] - out, low[2] + up],
    {
      ...{ from: 0, to: long, wide: [2.8, 4.6], proud: 0.09, lost: 0.02, wear: 0.05 },
      rows: Array.from({ length: many }, (_, i) => ({
        low: (i * wide) / many,
        high: ((i + 1) * wide) / many,
      })),
      colour: (_, chance) => (chance > 0.6 ? 0x5b6872 : chance > 0.3 ? 0x53606a : 0x62707a),
    },
  );
}

/** A line of cut stones round an opening, in a plane. */
export interface Frame {
  readonly from: number;
  readonly to: number;
  readonly low: number;
  readonly high: number;
  /** The head comes down by this much on the side of `from`, or if less than nothing, of `to`. */
  readonly drop: number;
  /** How far each corner is swept, at `from` and at `to`. */
  readonly sweep: Vec2;
  /** Half of how broad the stones are, and half of how deep. */
  readonly half?: number;
  readonly deep?: number;
  /** How far into the room its middle stands. */
  readonly into?: number;
  /** Fills up what is left over it to this level, on both of its faces. */
  readonly fill?: number | ((u: number) => number);
  /** The filling goes this far out on both sides as well. */
  readonly brim?: number;
  /** Shuts what lies behind the wall round it, as far as this. */
  readonly shut?: number;
  readonly metal?: boolean;
  readonly long?: readonly [number, number];
}

/**
 * What goes round every way through: two legs and a head in one line. One corner is swept in a
 * long curve and the other in a short one, so that the head comes down on one side.
 */
export function frame(
  m: Mason,
  place: (u: number, y: number, into: number) => Vec3,
  {
    from,
    to,
    low,
    high,
    drop,
    sweep,
    fill,
    shut,
    brim = 0,
    half = 0.3,
    deep = 0.4,
    into = -0.02,
    metal = true,
    long = [0.85, 1.6],
  }: Frame,
) {
  const [a, b] = [from - half, to + half];
  const [ha, hb] = [high + half - max(0, drop), high + half + min(0, drop)];
  const run = hypot(b - a, hb - ha);
  const [eu, ey] = [(b - a) / run, (hb - ha) / run];
  const [ra, rb] = sweep;
  const line: Vec2[] = [[a, low - 0.3]];
  const bend = (p: Vec2, c: Vec2, q: Vec2, r: number) => {
    const n = max(3, Math.round(r * 2.6));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      line.push(
        [0, 1].map(
          (k) => (1 - t) ** 2 * (p[k] ?? 0) + 2 * t * (1 - t) * (c[k] ?? 0) + t * t * (q[k] ?? 0),
        ) as unknown as Vec2,
      );
    }
  };
  bend([a, ha - ra], [a, ha], [a + eu * ra, ha + ey * ra], ra);
  bend([b - eu * rb, hb - ey * rb], [b, hb], [b, hb - rb], rb);
  line.push([b, low - 0.3]);
  const [p, q] = [place(0, 0, 0), place(0, 0, 1)];
  const way = track(
    line.map(([u, y]) => place(u, y, into)),
    [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
  );
  const seed = from + low;
  const heavy = ra > rb ? high - low + 0.3 - ra * 0.2 : way.long - (high - low + 0.3) + rb * 0.2;
  const outline: Outline = (metres) => {
    const foot = min(metres, way.long - metres);
    // It is heaviest where it is swept the furthest.
    const brow = 0.42 * exp(-(((metres - heavy) / (1.1 * max(ra, rb))) ** 2));
    const w = half * (1 + brow + 0.2 * exp(-max(0, foot - 0.3) / 0.5));
    const [c, e] = [min(0.13, half * 0.36), min(0.16, half * 0.45)];
    return [
      [w, -deep + c],
      [w, deep - e],
      [w - e, deep],
      [e - w, deep],
      [-w, deep - e],
      [-w, c - deep],
      [c - w, -deep],
      [w - c, -deep],
    ];
  };
  const cuts = [0];
  for (let i = 0; ; i++) {
    const next = (cuts.at(-1) ?? 0) + long[0] + (long[1] - long[0]) * pick(i, seed, 3);
    if (next > way.long - long[0] * 0.75) break;
    cuts.push(next);
  }
  cuts.push(way.long);
  const stones = [0x68777e, 0x74838a, 0x5f6e76, 0x7d8b8e];
  voussoirs(m, way, outline, {
    cuts,
    // Only those in the corners have to follow a curve.
    bends: (start, end) =>
      [
        [ha - ra - low + 0.3, ra],
        [way.long - (hb - low + 0.3), rb],
      ].some(([at = 0, r = 0]) => end > at && start < at + 1.7 * r)
        ? pieces(end - start, 0.5) - 1
        : 0,
    colour: (i) => stones[floor(pick(i, seed, 5) * 4)] ?? old.mid,
    wear: 0.12,
  });
  if (metal) {
    // One line along the front, that somebody has pulled a length out of.
    const torn = 0.3 + 0.4 * pick(seed, 1, 1);
    const thread = (start: number, end: number) => {
      const many = max(1, Math.round((end - start) / 0.6));
      const w = min(0.05, half * 0.16);
      m.chain(
        Array.from({ length: many + 1 }, (_, i) => {
          const station = way.at(start + ((end - start) * i) / many);
          return (
            [
              [-w, deep - 0.03],
              [w, deep - 0.03],
              [w * 0.7, deep + 0.02],
              [-w * 0.7, deep + 0.02],
            ] as const
          ).map((at) => beside(station, at));
        }),
        () => old.alloy,
        { loose: true },
      );
    };
    thread(1.1, way.long * torn);
    thread(way.long * torn + 1.3, way.long - 0.9);
  }
  const middle = place((from + to) / 2, high, 0);
  m.within([middle[0], middle[2]], () => {
    const flat = (points: readonly Vec2[], at: number, front: boolean, colour: number) => {
      const face = points.map(([u, y]) => place(u, y, at));
      const heart = place((from + to) / 2, high, front ? at - 1 : at + 1);
      m.outward(face, heart, colour, 0.9);
    };
    /** From leg to leg along the head, with everything that lies over it. */
    const under: Vec2[] = line.filter(([u], i) => i && u - (line[i - 1]?.[0] ?? 0) > 1e-4);
    under.unshift([a, ha - ra]);
    const strips = (
      points: readonly Vec2[],
      top: (u: number) => number,
      at: number,
      front: boolean,
    ) => {
      points.forEach((to, i) => {
        const from = points[i - 1];
        if (from && to[0] - from[0] > 1e-4)
          flat([from, to, [to[0], top(to[0])], [from[0], top(from[0])]], at, front, 0x586770);
      });
    };
    /** The same, and so far out on both sides, down to the ground. */
    const round = (by: number): Vec2[] => {
      const foot = (u: number): Vec2 => [u, low - 0.6];
      const [left, right] = [3, 2, 1, 0]
        .map((i) => (by * i) / 3)
        .reduce<[Vec2[], Vec2[]]>(
          ([left, right], off) => [
            [...left, foot(a - off)],
            [foot(b + off), ...right],
          ],
          [[], []],
        );
      return [...left, ...under, ...right];
    };
    if (fill !== undefined) {
      const top = typeof fill === 'number' ? () => fill : fill;
      for (const front of [true, false])
        strips(brim ? round(brim) : under, top, into + (front ? 1 : -1) * deep * 0.55, front);
    }
    if (shut !== undefined)
      strips(round(half + shut), () => high + shut, into - deep + 0.06, false);
  });
}

/**
 * A rib under the ceiling, that comes up out of the curve of one wall and goes down into the other.
 * `u` is where it runs, and it goes from side to side of a room that is `wide` across.
 */
export function rib(
  m: Mason,
  place: (across: number, y: number, on: number) => Vec3,
  {
    wide,
    top,
    reach,
    foot,
    half = 0.22,
    deep = 0.42,
    seed = 0,
  }: {
    readonly wide: number;
    readonly top: number;
    readonly reach: number;
    /** How far down it comes on either side, counted from the ceiling. */
    readonly foot: Vec2;
    readonly half?: number;
    readonly deep?: number;
    readonly seed?: number;
  },
) {
  const points: Vec3[] = [];
  const sweep = reach + 0.35;
  const curve = (down: number): Vec2[] => {
    const list: Vec2[] = [];
    // Its foot goes back into the wall.
    if (down > sweep) list.push([STAND - 0.16, down], [STAND + 0.06, down - 0.45]);
    for (let i = 0; i <= 5; i++) {
      const a = (i / 5) * (PI / 2);
      const [u, y] = [STAND + 0.1 + sweep * (1 - cos(a)), 0.14 + sweep * (1 - sin(a))];
      if (y < down) list.push([u, y]);
    }
    return list;
  };
  for (const [u, down] of curve(foot[0])) points.push(place(u, top - down, 0));
  for (const [u, down] of curve(foot[1]).reverse()) points.push(place(wide - u, top - down, 0));
  const [p, q] = [place(0, 0, 0), place(0, 0, 1)];
  const way = track(points, [q[0] - p[0], q[1] - p[1], q[2] - p[2]]);
  const under = way.at(way.long / 2).u[1] < 0 ? 1 : -1;
  const outline: Outline = (metres) => {
    const end = min(metres, way.long - metres);
    const d =
      deep * (1 - 0.45 * exp(-end / 0.35)) + 0.1 * exp(-(((metres - way.long / 2) / 3) ** 2));
    const section: Vec2[] = [
      [d * under, -half * 0.55],
      [d * under, half * 0.55],
      [d * 0.6 * under, half],
      [-0.3 * under, half],
      [-0.3 * under, -half],
      [d * 0.6 * under, -half],
    ];
    return under > 0 ? section : section.reverse();
  };
  const cuts = [0];
  for (let i = 0; ; i++) {
    const next = (cuts.at(-1) ?? 0) + 1.8 + 1.1 * pick(i, seed, top);
    if (next > way.long - 1.2) break;
    cuts.push(next);
  }
  cuts.push(way.long);
  voussoirs(m, way, outline, {
    cuts,
    bends: 0,
    colour: (i) => [0x6b7981, 0x77868d, 0x65747c][floor(pick(i, seed, 2) * 3)] ?? old.mid,
  });
  return way;
}
