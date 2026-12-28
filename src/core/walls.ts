import type { Vec3 } from '../contracts';

type Point = [number, number, number];
const { abs, atan2, cos, hypot, max, min, PI, sin } = Math;

/** A closed box that something swims round. */
export interface Block {
  readonly at: Vec3;
  readonly half: Vec3;
  /** Which way its own X, Y and Z point, one after the other. */
  readonly axes: readonly number[];
  /** Its upright corners are cut off where |x| + |z| passes this. */
  readonly cut?: number | undefined;
  /** It belongs to something that drives about, so whoever is in its way has to be quick. */
  readonly moves?: boolean;
  /** Nothing but air. Nobody can swim there, but what grows or walks on the bed is still there. */
  readonly air?: boolean;
}

/** The axes of a box that is turned about the vertical, and then has its own +X raised by `lean`. */
export function upright(turn: number, lean = 0): number[] {
  const [c, s] = [cos(turn), sin(turn)];
  const [flat, up] = [cos(lean), sin(lean)];
  return [c * flat, up, -s * flat, -c * up, flat, s * up, s, 0, c];
}

/** Deeper in than this is no brush with a wall. Something was built, or parked, on top of it. */
const DEEP = 0.4;
/** Metres a second at which whoever that has happened to swims out. */
const LEAVES = 5;
const FLEES = 16;
/** Something that stays where it is may rock on the waves by this much. */
const ROCKS = 1;
/** Long enough to be out of anywhere, for somebody whom nobody has seen until now. */
export const AT_ONCE = 99;
/** Room that somebody going round a corner leaves, on top of their own girth. */
const BERTH = 0.45;

const away: Point = [0, 0, 0];
const local: Point = [0, 0, 0];

function into({ at, axes }: Block, x: number, y: number, z: number): Point {
  const [dx, dy, dz] = [x - at[0], y - at[1], z - at[2]];
  for (const k of [0, 1, 2] as const)
    local[k] = dx * (axes[k * 3] ?? 0) + dy * (axes[k * 3 + 1] ?? 0) + dz * (axes[k * 3 + 2] ?? 0);
  return local;
}

/** Metres from a point to the outside of a box, less than 0 within it. `away` is the way out. */
function probe(block: Block, x: number, y: number, z: number): number {
  const { half, axes, cut } = block;
  const [lx, ly, lz] = into(block, x, y, z);
  const [qx, qy, qz] = [abs(lx) - half[0], abs(ly) - half[1], abs(lz) - half[2]];
  let far = max(qx, qy, qz);
  let [nx, ny, nz] = [0, 0, 0];
  if (far > 0) {
    [nx, ny, nz] = [max(0, qx), max(0, qy), max(0, qz)];
    far = hypot(nx, ny, nz);
    [nx, ny, nz] = [nx / far, ny / far, nz / far];
  } else if (qx === far) nx = 1;
  else if (qy === far) ny = 1;
  else nz = 1;
  if (cut !== undefined) {
    const off = (abs(lx) + abs(lz) - cut) / Math.SQRT2;
    if (off > far) {
      far = off;
      [nx, ny, nz] = [Math.SQRT1_2, 0, Math.SQRT1_2];
    }
  }
  if (lx < 0) nx = -nx;
  if (ly < 0) ny = -ny;
  if (lz < 0) nz = -nz;
  for (const k of [0, 1, 2] as const)
    away[k] = nx * (axes[k] ?? 0) + ny * (axes[3 + k] ?? 0) + nz * (axes[6 + k] ?? 0);
  return far;
}

/** Whether the straight way from `a` to `b` comes nearer than `girth` to a box. */
function crosses(block: Block, a: Vec3, b: Vec3, girth: number): boolean {
  const { half, cut } = block;
  const [ax, ay, az] = into(block, a[0], a[1], a[2]);
  const [bx, by, bz] = into(block, b[0], b[1], b[2]);
  let [from, to] = [0, 1];
  const slab = (p: number, q: number, wide: number): boolean => {
    const by = q - p;
    if (abs(by) < 1e-9) return abs(p) < wide;
    const [s, t] = [(-wide - p) / by, (wide - p) / by];
    from = max(from, min(s, t));
    to = min(to, max(s, t));
    return from < to;
  };
  return (
    slab(ax, bx, half[0] + girth) &&
    slab(az, bz, half[2] + girth) &&
    slab(ay, by, half[1] + girth) &&
    (cut === undefined ||
      (slab(ax + az, bx + bz, cut + girth * Math.SQRT2) &&
        slab(ax - az, bx - bz, cut + girth * Math.SQRT2)))
  );
}

/** Boxes that belong together, such as the rooms of one home, or the hull of one vehicle. */
export class Structure {
  /** A ball round all of it. */
  readonly at: Vec3;
  readonly reach: number;
  readonly top: number;
  private outline: readonly (readonly [x: number, z: number])[] | null = null;

  constructor(
    readonly blocks: readonly Block[],
    /** It stays where it is, so whoever has a fixed round can be led past it. */
    readonly fixed = true,
  ) {
    const low: Point = [Infinity, Infinity, Infinity];
    const high: Point = [-Infinity, -Infinity, -Infinity];
    for (const corner of blocks.flatMap(cornersOf))
      for (const k of [0, 1, 2] as const) {
        low[k] = min(low[k], corner[k]);
        high[k] = max(high[k], corner[k]);
      }
    this.at = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2];
    this.reach = hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 2;
    this.top = high[1];
  }

  /** The corners that a string laid round all of it would touch, by the way they lie from its middle. */
  get hull(): readonly (readonly [x: number, z: number])[] {
    if (this.outline) return this.outline;
    const all = this.blocks
      .flatMap(cornersOf)
      .map(([x, , z]) => [x, z] as const)
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (points: typeof all) => {
      const line: (readonly [number, number])[] = [];
      for (const p of points) {
        for (;;) {
          const [a, b] = [line.at(-2), line.at(-1)];
          if (!a || !b) break;
          if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-6) break;
          line.pop();
        }
        line.push(p);
      }
      return line.slice(0, -1);
    };
    const { at } = this;
    return (this.outline = [...half(all), ...half([...all].reverse())].sort(
      (a, b) => atan2(a[1] - at[2], a[0] - at[0]) - atan2(b[1] - at[2], b[0] - at[0]),
    ));
  }

  /** The same thing, for all that somebody large has to know of it. */
  isLike({ at, reach }: Structure): boolean {
    return apart(at, this.at) < ROCKS && Math.abs(reach - this.reach) < ROCKS;
  }

  crossed(a: Vec3, b: Vec3, girth: number): boolean {
    return this.blocks.some((block) => crosses(block, a, b, girth));
  }
}

export function cornersOf({ at, half, axes }: Block): Point[] {
  return [0, 1, 2, 3, 4, 5, 6, 7].map((n) => {
    const by = [
      n & 1 ? half[0] : -half[0],
      n & 2 ? half[1] : -half[1],
      n & 4 ? half[2] : -half[2],
    ] as const;
    return [0, 1, 2].map(
      (k) =>
        (at[k] ?? 0) +
        by[0] * (axes[k] ?? 0) +
        by[1] * (axes[3 + k] ?? 0) +
        by[2] * (axes[6 + k] ?? 0),
    ) as Point;
  });
}

/** Metres from a point to the way between two others. */
function beside(p: Vec3, a: Vec3, b: Vec3): number {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const long = dx * dx + dy * dy + dz * dz;
  const on = (p[0] - a[0]) * dx + (p[1] - a[1]) * dy + (p[2] - a[2]) * dz;
  const t = long > 0 ? max(0, min(1, on / long)) : 0;
  return hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1], a[2] + dz * t - p[2]);
}

const apart = (a: Vec3, b: Vec3) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * Everything that somebody has built or parked in the sea, for whatever swims there. An animal goes
 * round it, or over it, as it would go round a rock, and may come right up to the glass.
 */
export class Walls {
  structures: readonly Structure[] = [];
  /** Goes up whenever something that stays where it is was built or taken down. */
  version = 0;
  /** The last of those that happened while nobody was there to see it, as when a save is loaded. */
  unseen = 0;
  private standing: readonly Structure[] = [];
  private readonly out: Point = [0, 0, 0];
  private readonly end: Point = [0, 0, 0];
  private readonly turn: Point = [0, 0, 0];
  /** Whoever asks has feet or roots, and does not mind air. */
  private footed = false;
  /** What was nearest the last time that anybody asked. */
  private moves = false;

  /** What stands there in this frame. */
  update(next: readonly Structure[], unseen = false): void {
    this.structures = next;
    const { standing } = this;
    let count = 0;
    let same = true;
    for (const one of next) {
      if (!one.fixed) continue;
      const before = standing[count++];
      same &&= before === one || (!!before && one.isLike(before));
    }
    if (same && count === standing.length) return;
    this.standing = next.filter((one) => one.fixed);
    this.version++;
    if (unseen) this.unseen = this.version;
  }

  /** The boxes near enough to matter to a whole crowd, or null where there is nothing. */
  around(at: Vec3, metres: number): Block[] | null {
    let found: Block[] | null = null;
    for (const one of this.structures) {
      if (apart(at, one.at) > one.reach + metres) continue;
      for (const block of one.blocks)
        if (apart(at, block.at) < metres + hypot(...block.half)) (found ??= []).push(block);
    }
    return found;
  }

  /** Metres to the nearest wall, as far as `least`. Leaves the way out of it in `out`. */
  private near(p: Vec3, least: number, blocks?: readonly Block[]): number {
    const { out } = this;
    const look = (list: readonly Block[]) => {
      for (const block of list) {
        if (this.footed && block.air) continue;
        const far = probe(block, p[0], p[1], p[2]);
        if (far >= least) continue;
        least = far;
        this.moves = !!block.moves;
        for (const k of [0, 1, 2] as const) out[k] = away[k];
      }
    };
    if (blocks) look(blocks);
    else
      for (const one of this.structures) if (apart(p, one.at) - one.reach < least) look(one.blocks);
    return least;
  }

  /** Metres to the nearest wall, less than 0 inside, or `most` if there is none so near. */
  gap(p: Vec3, most = 40): number {
    return this.near(p, most);
  }

  holds(p: Vec3, margin = 0): boolean {
    return this.near(p, margin) < margin;
  }

  /** The same for whoever stands on the ground, or grows there. Air is in nobody's way. */
  bars(p: Vec3, margin = 0): boolean {
    this.footed = true;
    const held = this.holds(p, margin);
    this.footed = false;
    return held;
  }

  /** The nearest open water to a point that is inside, sideways or over the top. */
  private exit(p: Vec3, girth: number, roof: number, out: Point): Point {
    let least = Infinity;
    const spot: Point = [0, 0, 0];
    let within: Structure | null = null;
    for (const one of this.structures) {
      if (apart(p, one.at) - one.reach > girth) continue;
      for (const block of one.blocks) {
        if (probe(block, p[0], p[1], p[2]) >= girth) continue;
        within ??= one;
        const [lx, ly, lz] = into(block, p[0], p[1], p[2]);
        const { half, axes } = block;
        for (const [k, l] of [
          [0, lx],
          [2, lz],
          [1, ly],
        ] as const)
          // Never down, because the bed is there.
          for (const side of k === 1 ? [1] : [1, -1]) {
            const by = side * (half[k] + girth + 0.01) - l;
            if (abs(by) >= least) continue;
            for (const i of [0, 1, 2] as const) spot[i] = p[i] + by * (axes[k * 3 + i] ?? 0);
            if (spot[1] > max(roof, p[1]) || this.holds(spot, girth)) continue;
            least = abs(by);
            for (const i of [0, 1, 2] as const) out[i] = spot[i];
          }
      }
    }
    if (least < Infinity || !within) return least < Infinity ? out : copy(p, out);
    // In the middle of many rooms. Over all of them, or else out past the end of them.
    copy(p, out);
    if (within.top + girth < roof) out[1] = within.top + girth + 0.01;
    else {
      const [dx, dz] = [p[0] - within.at[0], p[2] - within.at[2]];
      const flat = max(0.01, hypot(dx, dz));
      const far = within.reach + girth;
      out[0] = within.at[0] + (flat > 0.02 ? dx / flat : 1) * far;
      out[2] = within.at[2] + (flat > 0.02 ? dz / flat : 0) * far;
    }
    return out;
  }

  /** Move a place that somebody wants to be to the nearest one that is not inside anything. */
  free(p: Point, girth: number, roof = -0.4, blocks?: readonly Block[]): void {
    if (this.near(p, girth, blocks) < girth) this.exit(p, girth, roof, p);
  }

  /** Slow down on the way to a wall, so that nobody runs into one. */
  cushion(p: Vec3, v: Point, girth: number, blocks?: readonly Block[]): void {
    const most = girth + 0.25 + 0.4 * hypot(v[0], v[1], v[2]);
    const { out } = this;
    for (let i = 0; i < 2; i++) {
      const far = this.near(p, most, blocks);
      if (far >= most) return;
      const inward = -(v[0] * out[0] + v[1] * out[1] + v[2] * out[2]);
      const over = inward - max(0, far - girth) * 2.5;
      if (over <= 0) return;
      for (const k of [0, 1, 2] as const) v[k] += out[k] * over;
    }
  }

  /**
   * Hold somebody off every wall. `bed` is how low they can go. Where there is no room for them
   * under something they come out at the side of it.
   */
  keep(
    p: Point,
    v: Point | null,
    girth: number,
    dt: number,
    { bed = -Infinity, roof = -0.4, blocks }: Keeping = {},
  ): boolean {
    const { out, end } = this;
    for (let i = 0; i < 4; i++) {
      const far = this.near(p, girth, blocks);
      if (far >= girth) return i > 0;
      const by = girth - far;
      const squeezed = out[1] < -0.3 && p[1] + out[1] * by < bed;
      // In a nook, every push out of one wall is a push into the next.
      const nook = i === 3;
      if (far < -DEEP || nook || squeezed || p[1] + out[1] * by > max(roof, p[1])) {
        const pace = this.moves ? FLEES : LEAVES;
        this.exit(p, girth, roof, end);
        const off = max(1e-6, apart(p, end));
        const step = min(1, (pace * dt) / off);
        for (const k of [0, 1, 2] as const) {
          if (v) v[k] = ((end[k] - p[k]) / off) * min(pace, off * 4);
          p[k] += (end[k] - p[k]) * step;
        }
        return true;
      }
      const inward = v ? min(0, v[0] * out[0] + v[1] * out[1] + v[2] * out[2]) : 0;
      for (const k of [0, 1, 2] as const) {
        p[k] += out[k] * (by + 1e-4);
        if (v) v[k] -= out[k] * inward;
      }
    }
    return true;
  }

  /**
   * Where to make for on the way from `p` to `goal`, if there is something in between. Returns how
   * far it is that way. `roof` is as high as whoever asks can go.
   */
  detour(p: Vec3, goal: Vec3, girth: number, roof: number, out: Point): number {
    copy(goal, out);
    let block: Structure | null = null;
    let least = Infinity;
    if (this.structures.length) this.free(out, girth, roof);
    for (const one of this.structures) {
      const far = apart(p, one.at) - one.reach;
      if (far >= least || beside(one.at, p, out) > one.reach + girth) continue;
      if (one.crossed(p, out, girth * 0.8)) [block, least] = [one, far];
    }
    if (!block) return apart(p, out);
    const to: Vec3 = [out[0], out[1], out[2]];
    let best = Infinity;
    // Over the top of it.
    const high = block.top + girth + 0.2;
    if (high < roof) {
      const flat = hypot(to[0] - p[0], to[2] - p[2]);
      best = hypot(flat, max(0, high - p[1])) + max(0, high - to[1]);
      const up = p[1] > high - 0.4;
      // Straight up along the wall, and then across.
      const lead = up ? 1 : min(1, max(0.2, least) / max(0.1, flat));
      out[0] = p[0] + (to[0] - p[0]) * lead;
      out[1] = high + 0.2;
      out[2] = p[2] + (to[2] - p[2]) * lead;
    }
    for (const way of [1, -1]) best = this.past(block, p, to, girth, way, best, out);
    return best < Infinity ? best : apart(p, out);
  }

  /** Round it by one side. Only if that is shorter than `best` does it change `out`. */
  private past(
    block: Structure,
    p: Vec3,
    to: Vec3,
    girth: number,
    way: number,
    best: number,
    out: Point,
  ): number {
    const { hull, at } = block;
    const { turn } = this;
    const from = atan2(p[2] - at[2], p[0] - at[0]);
    /** How far round a place is from here, this way. */
    const round = (x: number, z: number) => {
      const by = (way * (atan2(z - at[2], x - at[0]) - from)) % (PI * 2);
      return by < 0 ? by + PI * 2 : by;
    };
    const end = round(to[0], to[2]);
    let far = 0;
    let last: Vec3 = to;
    let found = false;
    // From the far end back, for as long as each corner cannot be seen from here.
    const first = way > 0 ? hull.length - 1 : 0;
    const corners: { x: number; z: number; by: number }[] = [];
    for (let i = first; i >= 0 && i < hull.length; i -= way) {
      const [x, z] = hull[i] ?? [0, 0];
      const by = round(x, z);
      if (by > 0.03 && by < end) corners.push({ x, z, by });
    }
    corners.sort((a, b) => b.by - a.by);
    for (const { x, z, by } of corners) {
      const flat = max(0.01, hypot(x - at[0], z - at[2]));
      const wide = 1 + ((girth + BERTH) * 1.3) / flat;
      const spot: Vec3 = [
        at[0] + (x - at[0]) * wide,
        p[1] + ((to[1] - p[1]) * by) / max(0.01, end),
        at[2] + (z - at[2]) * wide,
      ];
      far += apart(spot, last);
      last = spot;
      copy(spot, turn);
      found = true;
      if (!block.crossed(p, spot, girth * 0.8)) break;
    }
    if (!found) return best;
    far += apart(p, last);
    if (far >= best) return best;
    copy(turn, out);
    return far;
  }

  /** Out of the way of a wall, for somebody who only walks. */
  shoo(p: Point, girth: number, dt: number): void {
    if (!this.structures.length) return;
    this.footed = true;
    this.keep(p, null, girth, dt, { roof: -Infinity });
    this.footed = false;
  }

  /** Whether any part of something `tall` that is rooted at `p` is inside. */
  covers([x, y, z]: Vec3, tall: number, girth: number): boolean {
    if (!this.structures.length) return false;
    return [0, 0.5, 1].some((up) => this.bars([x, y + tall * up, z], girth));
  }

  /** The top of whatever stands within `metres` of here, for somebody who goes by overhead. */
  over(x: number, z: number, metres: number): number {
    let top = -Infinity;
    for (const one of this.structures)
      if (hypot(x - one.at[0], z - one.at[2]) < one.reach + metres) top = max(top, one.top);
    return top;
  }

  /** The nearest place to `at` with `radius` metres of open water round it, and where it `fits`. */
  berth(at: Vec3, radius: number, fits: (at: Vec3) => boolean = () => true): Vec3 {
    if (!this.holds(at, radius)) return at;
    for (let off = 1; off < 60; off++)
      for (let i = 0; i < 17; i++) {
        const turn = (i * PI) / 8;
        const spot: Vec3 =
          i < 16
            ? [at[0] + sin(turn) * off, at[1], at[2] + cos(turn) * off]
            : [at[0], at[1] + off, at[2]];
        if (!this.holds(spot, radius) && fits(spot)) return spot;
      }
    return at;
  }

  /**
   * How far a fixed way has to be led aside so that something `girth` wide gets past all that stands
   * on it: x and z for each mark. It goes by whichever side is nearer, and has room for it.
   */
  bend(way: Float32Array, { girth, low, high, fits }: Room): Float32Array {
    const count = way.length / 3;
    const moved = new Float32Array(count * 2);
    const wrap = (i: number) => ((i % count) + count) % count;
    const spot = (i: number): Vec3 => {
      const n = wrap(i);
      return [
        (way[n * 3] ?? 0) + (moved[n * 2] ?? 0),
        way[n * 3 + 1] ?? 0,
        (way[n * 3 + 2] ?? 0) + (moved[n * 2 + 1] ?? 0),
      ];
    };
    for (const one of this.standing) {
      const met = (i: number) => {
        const [x, y, z] = spot(i);
        if (hypot(x - one.at[0], z - one.at[2]) > one.reach + girth) return false;
        return one.blocks.some(
          (block) => probe(block, x, max(y + low, min(y + high, block.at[1])), z) < girth,
        );
      };
      const rest = Array.from({ length: count }, (_, i) => i).filter(met);
      const slack = Math.ceil(2 * girth + 8);
      while (rest.length) {
        // One stretch of it at a time, since it may come by here twice.
        const a = rest.shift() ?? 0;
        let b = a;
        while ((rest[0] ?? Infinity) - b < slack) b = rest.shift() ?? b;
        // The first and the last mark are neighbours.
        let start = a;
        while (a < slack && (rest.at(-1) ?? -Infinity) > start + count - slack)
          start = (rest.pop() ?? start) - count;
        const [p, q] = [spot(start - slack), spot(b + slack)];
        const long = max(0.01, hypot(q[0] - p[0], q[2] - p[2]));
        const [dx, dz] = [(q[0] - p[0]) / long, (q[2] - p[2]) / long];
        const bulks = one.blocks.map((block) => {
          const at = cornersOf(block).map(([x, , z]) => [
            (x - p[0]) * dx + (z - p[2]) * dz,
            (z - p[2]) * dx - (x - p[0]) * dz,
          ]);
          const [along, over] = [at.map(([t = 0]) => t), at.map(([, l = 0]) => l)];
          return {
            from: min(...along) - girth,
            to: max(...along) + girth,
            left: max(...over),
            right: -min(...over),
          };
        });
        const needs = [1, -1].map((side) => {
          const need: number[] = [];
          let shut = 0;
          for (let i = start - slack; i <= b + slack; i++) {
            const [x, y, z] = spot(i);
            const t = (x - p[0]) * dx + (z - p[2]) * dz;
            const l = (z - p[2]) * dx - (x - p[0]) * dz;
            let most = 0;
            for (const { from, to, left, right } of bulks)
              if (t > from && t < to)
                most = max(most, (side > 0 ? left : right) + girth - side * l);
            need.push(most);
            if (most && !fits(x - dz * most * side, y, z + dx * most * side)) shut++;
          }
          return { side, need, most: max(...need), cost: max(...need) + 4 * shut };
        });
        const [left, right] = needs;
        if (!left || !right) continue;
        const { side, need, most } = left.cost <= right.cost ? left : right;
        // As wide a curve as it takes, with nothing sudden about it.
        const ease = Math.ceil(max(girth + 4, most * 1.2) / 2);
        const span = need.length + 4 * ease;
        const at = (list: readonly number[], i: number) => list[i] ?? 0;
        let curve = Array.from({ length: span }, (_, i) => {
          let top = 0;
          for (let k = -2 * ease; k <= 2 * ease; k++) top = max(top, at(need, i - 2 * ease + k));
          return top;
        });
        for (let n = 0; n < 2; n++)
          curve = curve.map((_, i) => {
            let sum = 0;
            for (let k = -ease; k <= ease; k++) sum += at(curve, i + k);
            return sum / (2 * ease + 1);
          });
        curve.forEach((by, i) => {
          const n = wrap(start - slack - 2 * ease + i) * 2;
          moved[n] = (moved[n] ?? 0) - dz * by * side;
          moved[n + 1] = (moved[n + 1] ?? 0) + dx * by * side;
        });
      }
    }
    return moved;
  }
}

/** What somebody large needs, to get past something. */
export interface Room {
  /** Half of how wide it is. */
  readonly girth: number;
  /** How far it reaches up from its way, and down, which is less than 0. */
  readonly high: number;
  readonly low: number;
  /** Whether it could be here, for all that the bed has to say about it. */
  readonly fits: (x: number, y: number, z: number) => boolean;
}

/** Ground that nobody has built on, for somebody who needs `girth` metres to each side. */
export function footing(walls: Walls, girth = 0.35) {
  const at: Point = [0, 0, 0];
  return (x: number, z: number, below = Infinity): boolean => {
    if (!walls.structures.length || below === Infinity) return true;
    at[0] = x;
    // `below` is over its head.
    at[1] = below - 1.6;
    at[2] = z;
    return !walls.bars(at, girth);
  };
}

export interface Keeping {
  readonly bed?: number;
  readonly roof?: number;
  readonly blocks?: readonly Block[];
}

function copy(from: Vec3, to: Point): Point {
  for (const k of [0, 1, 2] as const) to[k] = from[k];
  return to;
}
