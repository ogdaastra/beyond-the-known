import type { Vec2, Vec3 } from '../../contracts';
import { roll, tone, type Mason } from './mason';

/** A place on the middle line of a stair, and the way it climbs there. */
export interface Spot {
  readonly at: Vec3;
  /** Level, one metre long. */
  readonly way: Vec2;
  /** Metres along the line from its foot. */
  readonly s: number;
}

const { ceil, cos, hypot, max, min, round, sin } = Math;

/**
 * The line that a stair takes: the straight runs between the given corners, with an arc in place of
 * each corner that is wide enough for the steps to turn on it. The land under it follows the same
 * line, so both are always cut to one shape.
 */
export class Trace {
  readonly spots: readonly Spot[];
  readonly long: number;
  /** The ground that the line itself lies in: from, to. */
  readonly box: readonly [low: Vec2, high: Vec2];

  constructor(
    corners: readonly Vec3[],
    readonly half: number,
  ) {
    const path = [...corners];
    if ((path.at(-1)?.[1] ?? 0) < (path[0]?.[1] ?? 0)) path.reverse();
    const line: { at: Vec3; way: Vec2 }[] = [];
    const run = (i: number) => {
      const [a, b] = [path[i] ?? [0, 0, 0], path[i + 1] ?? [0, 0, 0]];
      const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
      const flat = hypot(dx, dz) || 1;
      return { way: [dx / flat, dz / flat] as Vec2, flat, rise: (b[1] - a[1]) / flat };
    };
    path.forEach((p, i) => {
      const [from, to] = [run(i - 1), run(i)];
      if (i === 0 || i === path.length - 1) {
        line.push({ at: p, way: (i ? from : to).way });
        return;
      }
      const cross = from.way[0] * to.way[1] - from.way[1] * to.way[0];
      const angle = Math.atan2(cross, from.way[0] * to.way[0] + from.way[1] * to.way[1]);
      const bend = Math.tan(Math.abs(angle) / 2);
      // Two arcs share the run between them.
      const reach = min((2 * half + 0.5) * bend, 0.48 * min(from.flat, to.flat));
      const radius = reach / max(bend, 1e-6);
      const parts = max(1, ceil(Math.abs(angle) / 0.1));
      const [px, pz] = [p[0] - from.way[0] * reach, p[2] - from.way[1] * reach];
      const side = Math.sign(cross) || 1;
      const middle: Vec2 = [px - from.way[1] * radius * side, pz + from.way[0] * radius * side];
      for (let k = 0; k <= parts; k++) {
        const t = k / parts;
        const [c, s] = [cos(angle * t), sin(angle * t)];
        const way: Vec2 = [from.way[0] * c - from.way[1] * s, from.way[0] * s + from.way[1] * c];
        const level =
          p[1] + (t < 0.5 ? (2 * t - 1) * reach * from.rise : (2 * t - 1) * reach * to.rise);
        line.push({
          at: [middle[0] + way[1] * radius * side, level, middle[1] - way[0] * radius * side],
          way,
        });
      }
    });
    let s = 0;
    this.spots = line.map(({ at, way }, i) => {
      const last = line[i - 1]?.at ?? at;
      s += hypot(at[0] - last[0], at[2] - last[2]);
      return { at, way, s };
    });
    this.long = s;
    const [xs, zs] = [this.spots.map(({ at }) => at[0]), this.spots.map(({ at }) => at[2])];
    this.box = [
      [min(...xs), min(...zs)],
      [max(...xs), max(...zs)],
    ];
  }

  /** The place that lies `s` metres along it. */
  spot(s: number): Spot {
    const on = this.spots.findIndex((spot) => spot.s >= s);
    const i = on < 0 ? this.spots.length - 1 : max(1, on);
    const [a, b] = [this.spots[i - 1], this.spots[i]];
    if (!a || !b) throw new Error('A stair needs a foot and a head');
    const t = min(1, max(0, (s - a.s) / (b.s - a.s || 1)));
    const mix = (p: number, q: number) => p + (q - p) * t;
    const way: Vec2 = [mix(a.way[0], b.way[0]), mix(a.way[1], b.way[1])];
    const size = hypot(...way);
    return {
      at: [mix(a.at[0], b.at[0]), mix(a.at[1], b.at[1]), mix(a.at[2], b.at[2])],
      way: [way[0] / size, way[1] / size],
      s,
    };
  }

  /** The nearest point of it: how far off that is, its level, and how far along it lies. */
  near(x: number, z: number): [away: number, level: number, s: number] {
    let best = Infinity;
    let [on, share] = [1, 0];
    for (let i = 1; i < this.spots.length; i++) {
      const a = this.spots[i - 1]?.at;
      const b = this.spots[i]?.at;
      if (!a || !b) continue;
      const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
      const t = max(0, min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1)));
      const off = (x - a[0] - t * dx) ** 2 + (z - a[2] - t * dz) ** 2;
      if (off >= best) continue;
      best = off;
      [on, share] = [i, t];
    }
    const [a, b] = [this.spots[on - 1], this.spots[on]];
    if (!a || !b) return [best, 0, 0];
    return [Math.sqrt(best), a.at[1] + (b.at[1] - a.at[1]) * share, a.s + (b.s - a.s) * share];
  }

  /** How far outside of its walls a point is. Below 0 it is on the stair. */
  beyond(x: number, z: number): number {
    const [away, , s] = this.near(x, z);
    const { at, way } = this.spot(s);
    const on = (x - at[0]) * way[0] + (z - at[2]) * way[1];
    const across = Math.abs((x - at[0]) * way[1] - (z - at[2]) * way[0]);
    const [foot, head] = [s < 1e-6, s > this.long - 1e-6];
    if (!foot && !head) return max(away - this.half, -s, s - this.long);
    return max(across - this.half, foot ? -on : on);
  }
}

const traces = new WeakMap<readonly Vec3[], Trace>();
/** The line of a way, worked out only once. */
export function traced({ at, half }: { readonly at: readonly Vec3[]; readonly half: number }) {
  let known = traces.get(at);
  if (!known) traces.set(at, (known = new Trace(at, half)));
  return known;
}

export interface Look {
  /** Metres that the lowest and the highest tread lie over the ends of the line. */
  readonly lift?: number;
  readonly riser?: number;
  readonly treads?: readonly number[];
  readonly wall?: number;
  readonly crown?: number;
  readonly alloy?: number;
  /** Without walls, the steps go right up to the rock on both sides. */
  readonly walls?: boolean;
  /** How far down the walls go. */
  readonly foot?: number;
  /** Upright stones along the walls, in pairs. */
  readonly marked?: boolean;
}

const WALL = 0.36;
/** A stone of the walls for about every so many metres, and a marker for every fourth. */
const STONE = 2.1;
const usual = { lift: 0.12, riser: 0.2 } as const;

/** Where each step of a stair begins, and how high its tread is. The first one is the foot. */
export function flights(line: Trace, { lift = usual.lift, riser = usual.riser }: Look = {}) {
  const [low, high] = [line.spots[0]?.at[1] ?? 0, line.spots.at(-1)?.at[1] ?? 0];
  const count = max(1, round((high - low) / riser));
  const each = (high - low) / count;
  const treads: { readonly s: number; readonly level: number }[] = [];
  let i = 1;
  for (let k = 0; k < count; k++) {
    const level = low + k * each;
    // Over a level stretch the next step waits until the line climbs again.
    while (i < line.spots.length - 1 && (line.spots[i]?.at[1] ?? 0) <= level + 1e-6) i++;
    const [a, b] = [line.spots[i - 1], line.spots[i]];
    if (!a || !b) continue;
    const t = (level - a.at[1]) / (b.at[1] - a.at[1] || 1);
    treads.push({ s: a.s + (b.s - a.s) * max(0, t), level: level + each + lift });
  }
  return { treads, each };
}

/** Where the upright markers stand on the walls of a stair, in pairs, with the way that they face. */
export function markers(line: Trace, look: Look = {}) {
  const { lift = usual.lift, riser = usual.riser } = look;
  const count = max(1, round(line.long / STONE / 4));
  return Array.from({ length: count + 1 }, (_, i) => {
    const s = min(line.long - 0.3, max(0.3, (line.long * i) / count));
    const { at, way } = line.spot(s);
    return [-1, 1].map((side) => {
      const off = side * (line.half - WALL / 2);
      return {
        at: [at[0] - way[1] * off, at[1] + lift + riser + 0.1, at[2] + way[0] * off] as Vec3,
        turn: Math.atan2(-way[1], way[0]),
        side,
        pair: i,
      };
    });
  }).flat();
}

/**
 * Lays a stair. Neighbours share the line between them, so no two steps can lie in each other and
 * nothing can show between them, however the stair bends. Feet have worn the middle of the treads
 * hollow, and here and there an edge has broken away.
 */
export function layStair(m: Mason, line: Trace, look: Look = {}): void {
  const {
    lift = usual.lift,
    treads: colours = [tone.paving, 0x736b80, 0x877e90],
    wall = tone.slate,
    crown = 0x676079,
    walls = true,
    foot = 2.6,
    marked = walls,
  } = look;
  const { treads, each } = flights(line, look);
  const wide = line.half - (walls ? WALL : 0) + 0.02;
  const seed = (line.spots[0]?.at[0] ?? 0) + (line.spots[0]?.at[2] ?? 0);

  /** Corners along one line across the stair. `cuts` are fractions of its width from the middle. */
  const across = (s: number, cuts: readonly number[], y: (cut: number, i: number) => Vec2) => {
    return cuts.map((cut, i): Vec3 => {
      const [level, back] = y(cut, i);
      const { at, way } = line.spot(min(line.long, s + back));
      return [at[0] - way[1] * cut * wide, level, at[2] + way[0] * cut * wide];
    });
  };
  const strip = (
    near: readonly Vec3[],
    far: readonly Vec3[],
    paint: readonly number[],
    shade: readonly number[],
  ) => {
    for (let j = 1; j < near.length; j++) {
      const [a, b, c, d] = [near[j - 1], near[j], far[j], far[j - 1]];
      if (a && b && c && d) m.face([a, b, c, d], paint[j - 1] ?? tone.paving, shade);
    }
  };
  treads.forEach(({ s, level }, k) => {
    const next = treads[k + 1];
    const end = next?.s ?? line.long;
    const deep = end - s;
    const chance = (n: number) => roll(seed, k, n);
    const here = line.spot(s).at;
    // Three stones make a step, and their joints never stand over each other.
    const cuts = [-1, -0.42 + 0.24 * chance(1), 0.2 + 0.26 * chance(2), 1];
    const paint = [3, 4, 5].map(
      (n) => colours[Math.floor(chance(n) * colours.length) % colours.length] ?? tone.paving,
    );
    const worn = (cut: number) => 0.028 * (1 - cut * cut) * (0.7 + 0.6 * chance(6));
    const hurt = chance(7) < 0.1 ? 1 + Math.floor(chance(8) * 3) : -1;
    const lost = (i: number): Vec2 =>
      i === hurt || i === hurt - 3 ? [0.07 + 0.05 * chance(9), min(0.16, deep * 0.4)] : [0, 0];
    const under = k ? (treads[k - 1]?.level ?? level) : level - each - lift - foot;
    m.within([here[0], here[2]], () => {
      const base = across(s, cuts, (cut) => [under - (k ? worn(cut) * 0.4 : 0), 0]);
      const edge = across(s, cuts, (cut, i) => {
        const [down, back] = lost(i);
        return [level - worn(cut) - 0.03 - down, back * 0.6];
      });
      const nose = across(s, cuts, (cut, i) => {
        const [down, back] = lost(i);
        return [level - worn(cut) - down * 0.5, 0.035 + back];
      });
      strip(base, edge, paint, [0.62, 0.62, 0.86, 0.86]);
      strip(edge, nose, paint, [1.06]);
      // A landing is laid in several rows.
      const rows = max(1, round(deep / 1.5));
      let from = nose;
      for (let row = 1; row <= rows; row++) {
        const to = across(s + (deep * row) / rows, cuts, (cut) => [
          level - worn(cut) * (row < rows ? 1 : 0.4),
          0,
        ]);
        const tones =
          row === 1
            ? paint
            : paint.map(
                (_, n) =>
                  colours[Math.floor(roll(seed + row, k, n) * colours.length)] ?? tone.paving,
              );
        strip(from, to, tones, row === rows ? [1.02, 1.02, 0.8, 0.8] : [1.02]);
        from = to;
      }
    });
  });
  if (!walls) return;

  const stones = max(1, round(line.long / STONE));
  for (const side of [-1, 1])
    for (let i = 0; i < stones; i++) {
      const [s0, s1] = [(line.long * i) / stones, (line.long * (i + 1)) / stones];
      const stops = [
        s0,
        ...line.spots.map((spot) => spot.s).filter((s) => s > s0 + 0.25 && s < s1 - 0.25),
        s1,
      ]
        // An arc has more points than such a low wall needs.
        .filter((_, n, all) => n === 0 || n === all.length - 1 || n % 3 === 0 || all.length < 5);
      const chance = (n: number) => roll(seed + i, side, n);
      const proud = 0.03 * chance(1);
      // Some have been broken off at one end, but never lower than the steps beside them.
      const drop = chance(2) < 0.12 ? 0.09 + 0.06 * chance(3) : 0.015 * chance(4);
      const lower = chance(5) < 0.5 ? 1 : 0;
      const rings = stops.map((s, n) => {
        const { at, way } = line.spot(s);
        const t = n / (stops.length - 1);
        const top = at[1] + lift + each + 0.1 - drop * (lower ? t : 1 - t);
        const inner = line.half - WALL;
        const put = (off: number, y: number): Vec3 => [
          at[0] - way[1] * off * side,
          y,
          at[2] + way[0] * off * side,
        ];
        const outer = line.half + proud;
        return [
          put(inner, at[1] - 0.4),
          put(inner, top - 0.05),
          put(inner + 0.05, top),
          put(outer - 0.05, top),
          put(outer, top - 0.05),
          put(outer + 0.05, at[1] - foot),
        ];
      });
      const [first, last] = [rings[0] ?? [], rings.at(-1) ?? []];
      const colour = chance(6) > 0.7 ? crown : wall;
      m.within([first[0]?.[0] ?? 0, first[0]?.[2] ?? 0], () => {
        rings.forEach((ring, n) => {
          const before = rings[n - 1];
          if (!before) return;
          for (let j = 1; j < ring.length; j++) {
            const [a, b, c, d] = [before[j - 1], before[j], ring[j], ring[j - 1]];
            if (!a || !b || !c || !d) continue;
            const light = [[0.7, 0.95, 0.95, 0.7], [1.05], [1.1], [1.05], [0.98, 0.6, 0.6, 0.98]][
              j - 1
            ] ?? [1];
            m.face(
              side > 0 ? [a, b, c, d] : [d, c, b, a],
              colour,
              side > 0 ? light : [...light].reverse(),
            );
          }
        });
        m.face(side > 0 ? [...first].reverse() : first, colour, [0.8]);
        m.face(side > 0 ? last : [...last].reverse(), colour, [0.8]);
      });
    }
  if (!marked) return;
  // Markers in pairs, cut off at a slant like everything that they built.
  for (const { at, turn, side } of markers(line, look)) {
    const [c, s] = [cos(turn), sin(turn)];
    const ring = (y: number, size: number, slant = 0): Vec3[] =>
      (
        [
          [-1, -1],
          [-1, 1],
          [1, 1],
          [1, -1],
        ] as const
      ).map(([u, v]) => [
        at[0] + size * (u * c + v * s),
        at[1] + y + slant * v * side,
        at[2] + size * (v * c - u * s),
      ]);
    m.loft(
      [
        // Its foot goes into the wall.
        ring(-0.42, 0.05),
        ring(-0.24, 0.188),
        ring(0.36, 0.17),
        ring(0.37, 0.14),
        ring(0.42, 0.14),
        ring(0.43, 0.165),
        ring(0.62, 0.15, -0.09),
      ],
      [wall, wall, tone.alloy, tone.alloy, tone.alloy, crown],
      { open: true },
    );
  }
}

const BANK = 0.6;
/**
 * Holds up a floor on both sides of a stair that goes down through it: upright stones from the steps
 * to the floor, and a low coping over them. `floored` says where that floor lies.
 */
export function layBanks(
  m: Mason,
  line: Trace,
  level: number,
  floored: (x: number, z: number) => boolean,
  look: Look = {},
): void {
  const { wall = tone.slate, crown = tone.pale } = look;
  const stones = max(1, round(line.long / STONE));
  for (const side of [-1, 1])
    for (let i = 0; i < stones; i++) {
      const [s0, s1] = [(line.long * i) / stones, (line.long * (i + 1)) / stones];
      const [a, b] = [line.spot(s0), line.spot(s1)];
      const put = ({ at, way }: Spot, off: number, y: number): Vec3 => [
        at[0] - way[1] * off * side,
        y,
        at[2] + way[0] * off * side,
      ];
      const low = min(a.at[1], b.at[1]);
      const middle = put(line.spot((s0 + s1) / 2), line.half + 1.2, 0);
      if (low > level - 0.5 || !floored(middle[0], middle[2])) continue;
      const chance = roll(s0, side, level);
      const near = line.half + 0.02 + 0.04 * chance;
      const lay = (
        from: number,
        to: number,
        y0: number,
        y1: number,
        colour: number,
        open = false,
      ) => {
        const ring = (y: number, by: number) => [
          put(a, from + by, y),
          put(a, to, y),
          put(b, to, y),
          put(b, from + by, y),
        ];
        m.loft([ring(y0, 0), ring(y1 - 0.04, 0), ring(y1, 0.04)], [colour], { open });
      };
      lay(near, line.half + BANK, low - 1, level + 0.04, chance > 0.7 ? 0x524d66 : wall, true);
      lay(line.half - 0.05, line.half + BANK - 0.02, level + 0.04, level + 0.34, crown);
    }
}
/** How far a floor has to keep from a stair with such banks. */
export const banked = BANK - 0.04;
