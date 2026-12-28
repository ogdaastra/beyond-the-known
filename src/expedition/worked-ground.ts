import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Matrix4,
  Uint32BufferAttribute,
  Vector3,
} from 'three';
import { GROUNDWORK, type Beat, type BodyWork, type Vec2 } from '../contracts';
import { blend, clamp, dice, lerp, lumps, shade, smooth, TAU, type Shade } from './carve';

const { abs, cos, exp, hypot, max, min, round, sin } = Math;

/** The two hollows that hands leave, half as wide and half as long as this, in metres. */
const BOWL = { wide: 0.2, long: 0.145, deep: 0.125 } as const;
/** From one finger to the next. */
const FINGER = 0.0225;
/** How far round a fist everything breaks, and the biggest crater that it leaves. */
const [BREAKS, CRATER] = [0.17, 0.03];
/** The same just beside it, because the very middle of a bed is where all of its sides meet. */
export const levelOf = (shape: Surface, x: number, z: number): number | null =>
  topOf(shape, x + 0.007, z + 0.005) ?? topOf(shape, x - 0.006, z - 0.008);

/** Metres from the middle to everything that any of it could reach. */
const ROUND = 0.55;
/** Pieces that something breaks into under one blow. */
const SHARDS = 11;
/** How deep a boot goes in, and how far from one bar of its sole to the next. */
const [PRINT, BARS] = [0.036, 0.027];
/** How far each of the two boots is turned out. */
const SPLAYED = 0.16;
/** Seconds that the ground takes to give under each kind of blow. */
const GIVES: Readonly<Record<BodyWork, readonly number[]>> = {
  scoop: [0.42, 0.55],
  smash: [0.07, 0.07, 0.09],
  stomp: [0.07, 0.07, 0.09],
};

interface Surface {
  readonly at: ArrayLike<number>;
  readonly faces: ArrayLike<number>;
}
interface Raw {
  readonly at: number[];
  readonly tint: number[];
  readonly faces: number[];
}

/** Square metres. The middle of a bed is one point of very many corners. */
const SLACK = 1e-9;

/** How high the top of a shape is here, or null beside it. */
export function topOf({ at, faces }: Surface, x: number, z: number): number | null {
  let top: number | null = null;
  for (let i = 0; i < faces.length; i += 3) {
    const [a, b, c] = [(faces[i] ?? 0) * 3, (faces[i + 1] ?? 0) * 3, (faces[i + 2] ?? 0) * 3];
    const [ax, az] = [(at[a] ?? 0) - x, (at[a + 2] ?? 0) - z];
    const [bx, bz] = [(at[b] ?? 0) - x, (at[b + 2] ?? 0) - z];
    const [cx, cz] = [(at[c] ?? 0) - x, (at[c + 2] ?? 0) - z];
    const [u, v, w] = [bx * cz - cx * bz, cx * az - ax * cz, ax * bz - bx * az];
    // Seen from above it goes round the other way. What faces the ground is not its top.
    if (u > SLACK || v > SLACK || w > SLACK || u + v + w > -20 * SLACK) continue;
    const y = (u * (at[a + 1] ?? 0) + v * (at[b + 1] ?? 0) + w * (at[c + 1] ?? 0)) / (u + v + w);
    if (top === null || y > top) top = y;
  }
  return top;
}

/** The sides of it round the middle that can be seen from above. */
function facingUp({ at, faces }: Raw, takes: (corner: number) => boolean): number[] {
  const up: number[] = [];
  for (let i = 0; i < faces.length; i += 3) {
    const [a = 0, b = 0, c = 0] = [faces[i], faces[i + 1], faces[i + 2]];
    if (!takes(a)) continue;
    const [ax, az] = [at[a * 3] ?? 0, at[a * 3 + 2] ?? 0];
    if (abs(ax) > ROUND || abs(az) > ROUND) continue;
    const [bx, bz] = [(at[b * 3] ?? 0) - ax, (at[b * 3 + 2] ?? 0) - az];
    const [cx, cz] = [(at[c * 3] ?? 0) - ax, (at[c * 3 + 2] ?? 0) - az];
    if (bx * cz - cx * bz < 0) up.push(a, b, c);
  }
  return up;
}

/** The points of a shape after they have been moved. */
export function movedBy(geometry: BufferGeometry, by: Matrix4): Float32Array {
  const { position } = geometry.attributes;
  const at = new Float32Array((position?.count ?? 0) * 3);
  const one = new Vector3();
  for (let i = 0; position && i < position.count; i++)
    one
      .fromBufferAttribute(position, i)
      .applyMatrix4(by)
      .toArray(at, i * 3);
  return at;
}

/** Metres from the edge of a sole that points along -Z, and less than nothing inside of it. */
export function sole(x: number, z: number): number {
  // The ball of the foot, the heel, and what is narrow between them.
  const ball = hypot(x / 1, (z + 0.068) / 1.45) - 0.05;
  const heel = hypot(x + 0.002, (z - 0.092) / 1.12) - 0.036;
  const waist = max(abs(x) - 0.03 - 0.16 * abs(z - 0.03), abs(z - 0.025) - 0.075);
  return min(ball, heel, waist);
}
/** The same for a boot that came down at `on`, on that side. */
function printed(
  [ox, oz]: Vec2,
  side: number,
  x: number,
  z: number,
): readonly [far: number, along: number] {
  const [c, s] = [cos(SPLAYED * side), sin(SPLAYED * side)];
  const [dx, dz] = [x - ox, z - oz];
  const [px, pz] = [(dx * c + dz * s) * side, dz * c - dx * s];
  return [sole(px, pz), pz];
}

/** Cut every edge that is longer than `edge` in two, as often as it takes, wherever `near` says. */
function* refine(
  raw: Raw,
  edge: number,
  near: (x: number, y: number, z: number) => boolean,
): Generator<void, void> {
  const { at, tint } = raw;
  for (let pass = 0; pass < 6; pass++) {
    const halves = new Map<number, number>();
    const half = (a: number, b: number): number => {
      const key = min(a, b) * 1048576 + max(a, b);
      const known = halves.get(key);
      if (known !== undefined) return known;
      const mid = (k: number) => ((at[a * 3 + k] ?? 0) + (at[b * 3 + k] ?? 0)) / 2;
      const [x, y, z] = [mid(0), mid(1), mid(2)];
      const long = hypot(
        (at[a * 3] ?? 0) - (at[b * 3] ?? 0),
        (at[a * 3 + 1] ?? 0) - (at[b * 3 + 1] ?? 0),
        (at[a * 3 + 2] ?? 0) - (at[b * 3 + 2] ?? 0),
      );
      let made = -1;
      if (long > edge && near(x, y, z)) {
        made = at.length / 3;
        at.push(x, y, z);
        for (let k = 0; k < 4; k++)
          tint.push(((tint[a * 4 + k] ?? 0) + (tint[b * 4 + k] ?? 0)) / 2);
      }
      halves.set(key, made);
      return made;
    };
    const was = raw.faces.splice(0);
    let cut = false;
    for (let i = 0; i < was.length; i += 3) {
      let [a = 0, b = 0, c = 0] = [was[i], was[i + 1], was[i + 2]];
      let [ab, bc, ca] = [half(a, b), half(b, c), half(c, a)];
      const many = Number(ab >= 0) + Number(bc >= 0) + Number(ca >= 0);
      cut ||= many > 0;
      if (many === 0) raw.faces.push(a, b, c);
      else if (many === 3) raw.faces.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      else {
        // Turn it until the first side is cut, and the second one too if there are two.
        while (!(ab >= 0 && (many === 1 || bc >= 0))) [a, b, c, ab, bc, ca] = [b, c, a, bc, ca, ab];
        if (many === 1) raw.faces.push(a, ab, c, ab, b, c);
        else raw.faces.push(ab, b, bc, a, ab, bc, a, bc, c);
      }
    }
    if (!cut) return;
    yield;
  }
}

/** Which points hang together, as a number for each of them. */
function partsOf({ at, faces }: Raw): Int32Array {
  const root = Int32Array.from({ length: at.length / 3 }, (_, i) => i);
  const find = (i: number): number => {
    let top = i;
    while (root[top] !== top) top = root[top] ?? top;
    while (root[i] !== top) [i, root[i]] = [root[i] ?? top, top];
    return top;
  };
  for (let i = 0; i < faces.length; i += 3) {
    const a = find(faces[i] ?? 0);
    root[find(faces[i + 1] ?? 0)] = a;
    root[find(faces[i + 2] ?? 0)] = a;
  }
  return root.map((_, i) => find(i));
}

/** Something that moves as one. */
interface Piece {
  /** The middle of it. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly points: number[];
  /** A lump, and not a plate or a shard of one. */
  readonly solid: boolean;
  /** Broken off by the beat with this number, or lying there from the start. */
  readonly from: number;
  /** The beat that throws it there, if it comes out of the ground. */
  readonly thrown?: { readonly beat: number; readonly to: readonly [number, number, number] };
}

interface Broken {
  readonly pieces: readonly Piece[];
  /** Which points belong to what lies under it all, and how high that is at each beat. */
  readonly bed: readonly boolean[];
  readonly floors: readonly number[];
}
const WHOLE: Broken = { pieces: [], bed: [], floors: [] };

/** What breaks off, and what comes out of the ground, is a piece of its own from the start. */
function* breakUp(
  raw: Raw,
  coarse: Surface,
  by: BodyWork,
  levels: readonly number[],
  seed: number,
): Generator<void, Broken> {
  const pieces: Piece[] = [];
  const { beats } = GROUNDWORK[by];
  const { at, tint, faces } = raw;
  const roll = dice(seed);
  const parts = partsOf(raw);
  /** From where to where each part goes: across, along and up. */
  const boxes = new Map<number, [number, number, number, number, number, number]>();
  for (const [i, part] of parts.entries()) {
    const [x = 0, y = 0, z = 0] = [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]];
    const box = boxes.get(part) ?? [x, x, z, z, y, y];
    if (x < box[0]) box[0] = x;
    if (x > box[1]) box[1] = x;
    if (z < box[2]) box[2] = z;
    if (z > box[3]) box[3] = z;
    if (y < box[4]) box[4] = y;
    if (y > box[5]) box[5] = y;
    boxes.set(part, box);
  }
  const across = (part: number): number => {
    const [a, b, c, d] = boxes.get(part) ?? [0, 0, 0, 0];
    return max(b - a, d - c);
  };
  const flat = (part: number): boolean => {
    const [, , , , low, high] = boxes.get(part) ?? [0, 0, 0, 0, 0, 1];
    return high - low < 0.5 * across(part);
  };
  // What everything lies on is by far the widest, and never breaks.
  const bed = [...boxes.keys()].reduce((a, b) => (across(b) > across(a) ? b : a));
  /** Shards round each blow: a handful in the middle, and longer ones further out. */
  const seeds = beats.map(({ on: [x, z], hard }) =>
    Array.from({ length: SHARDS }, (_, i) => {
      const [a, r] = [i * 2.4 + roll(0, 0.7), i < 3 ? roll(0.005, 0.035) : roll(0.06, 0.15)];
      return [x + r * cos(a), z + r * sin(a), hard] as const;
    }),
  );
  const names = new Map<number, number>();
  const lumpy = new Set<number>();
  const copies = new Map<number, number>();
  const taken = new Set<number>();
  const add = (
    from: number,
    points: number[],
    x: number,
    y: number,
    z: number,
    thrown?: Piece['thrown'],
  ) => pieces.push({ x, y, z, from, points, solid: !!thrown, ...(thrown && { thrown }) }) - 1;
  for (let i = 0; i < faces.length; i += 3) {
    const corners = [faces[i] ?? 0, faces[i + 1] ?? 0, faces[i + 2] ?? 0];
    const part = parts[corners[0] ?? 0] ?? 0;
    if (part === bed) continue;
    const mid = (k: number) => corners.reduce((sum, c) => sum + (at[c * 3 + k] ?? 0), 0) / 3;
    const [x, z] = [mid(0), mid(2)];
    let name = part * 64;
    let from = -1;
    if (by === 'smash' && flat(part) && across(part) > 0.13)
      for (const [n, { on }] of beats.entries()) {
        const ragged = BREAKS * (0.72 + 0.5 * (lumps(x * 21, n * 7, z * 21) + 0.5));
        if (hypot(x - on[0], z - on[1]) > ragged) continue;
        let best = Infinity;
        let shard = 0;
        for (const [k, [sx, sz]] of (seeds[n] ?? []).entries()) {
          const far = hypot(x - sx, z - sz);
          if (far < best) [best, shard] = [far, k];
        }
        name += 1 + n * SHARDS + shard;
        from = n;
        break;
      }
    let piece = names.get(name);
    if (piece === undefined) {
      names.set(name, (piece = add(from, [], 0, 0, 0)));
      if (!flat(part)) lumpy.add(piece);
    }
    for (const [k, corner] of corners.entries()) {
      const key = piece * 1048576 + corner;
      let copy = copies.get(key);
      if (copy === undefined) {
        // The first piece to use a point keeps it, and every other one gets its own.
        copy = taken.has(corner) ? at.length / 3 : corner;
        if (taken.has(corner)) {
          at.push(at[corner * 3] ?? 0, at[corner * 3 + 1] ?? 0, at[corner * 3 + 2] ?? 0);
          for (let c = 0; c < 4; c++) tint.push(tint[corner * 4 + c] ?? 0);
        }
        taken.add(corner);
        copies.set(key, copy);
        pieces[piece]?.points.push(copy);
      }
      faces[i + k] = copy;
    }
  }
  for (const [i, { points, from }] of pieces.entries()) {
    const mid = (k: number) =>
      points.reduce((sum, p) => sum + (at[p * 3 + k] ?? 0), 0) / max(1, points.length);
    pieces[i] = { x: mid(0), y: mid(1), z: mid(2), points, from, solid: lumpy.has(i) };
  }
  yield;
  const under = { at, faces: facingUp(raw, (corner) => parts[corner] === bed) };
  const floors = beats.map(({ on: [x, z] }, n) => topOf(under, x, z) ?? (levels[n] ?? 0) - 0.03);
  // Crumbs and clods, folded away to nothing until the blow that throws them out.
  const [low, light] =
    by === 'smash'
      ? [shade(0xe4ded0, 0.1), shade(0xffffff, 0.3)]
      : [shade(0x6a2a1b), shade(0xb45a3f)];
  for (const [n, { on, hard }] of beats.entries()) {
    yield;
    for (let i = 0; i < (by === 'smash' ? 20 : 9) + round(8 * hard); i++) {
      const a = roll(0, TAU);
      const r = by === 'smash' ? roll(0.03, 0.12 + 0.17 * hard) : roll(0.1, 0.17 + 0.13 * hard);
      const s = roll(0.35, 1) ** 2 * (by === 'smash' ? 0.03 : 0.032) * (0.6 + 0.5 * hard) + 0.003;
      const [x, z] = [on[0] + r * cos(a), on[1] + r * sin(a)];
      // Nothing lies where a boot has yet to come down.
      const trodden = ({ on, side }: Beat) => printed(on, side, x, z)[0] < s;
      if (by === 'stomp' && beats.some(trodden)) continue;
      const y = topOf(coarse, x, z);
      if (y === null) continue;
      const first = at.length / 3;
      crumb(raw, [on[0], (levels[n] ?? 0) - 0.05, on[1]], s, roll, () => blend(low, light, roll()));
      const points = Array.from({ length: at.length / 3 - first }, (_, k) => first + k);
      add(n, points, on[0], (levels[n] ?? 0) - 0.05, on[1], {
        beat: n,
        to: [x, y + 0.35 * s, z],
      });
    }
  }
  return { pieces, floors, bed: Array.from(parts, (part) => part === bed) };
}

/**
 * A site made ready to be worked, a little at a time, because it is a few pictures' worth of sums.
 * `whole` is what stands there, and `into` leads from its own frame to that of the site. `deep` is how
 * far down it goes, and `levels` how high it is under each of the beats.
 */
export function* workUp(
  whole: BufferGeometry,
  into: Matrix4,
  by: BodyWork,
  levels: readonly number[],
  deep: number,
  seed = 1,
): Generator<void, WorkedGround> {
  const { color } = whole.attributes;
  const raw: Raw = {
    at: Array.from(movedBy(whole, into)),
    tint: Array.from(color?.array ?? []),
    faces: Array.from(whole.index?.array ?? []),
  };
  const coarse = { at: raw.at.slice(), faces: facingUp(raw, () => true) };
  yield;
  const { beats } = GROUNDWORK[by];
  const wanted = {
    scoop: [0.0125, (x: number, z: number) => hypot(x / BOWL.wide, z / BOWL.long) < 1.45],
    smash: [
      0.02,
      (x: number, z: number) => beats.some(({ on: [a, b] }) => hypot(x - a, z - b) < 0.13),
    ],
    stomp: [
      0.0105,
      (x: number, z: number) =>
        beats.some(({ on, side }) => abs(printed(on, side, x, z)[0] + 0.012) < 0.044),
    ],
  } as const;
  const [edge, near] = wanted[by];
  yield* refine(raw, edge, (x, y, z) => y > -0.09 && near(x, z));
  const broken = by === 'scoop' ? WHOLE : yield* breakUp(raw, coarse, by, levels, seed);
  yield;
  return new WorkedGround(raw, broken, whole, into, by, levels, deep);
}

/**
 * What is left of a site that somebody has worked with their hands or boots: a copy of its shape
 * that gives way under every beat, right where that lands, and stays so until it has grown back.
 */
export class WorkedGround {
  readonly geometry = new BufferGeometry();
  /** Metres, in the frame of the site. */
  private readonly start: Float32Array;
  private readonly now: Float32Array;
  private readonly was: Float32Array;
  private readonly will: Float32Array;
  private readonly paint: Float32Array;
  private readonly painted: Float32Array;
  private readonly pieces: readonly Piece[];
  private readonly bed: readonly boolean[];
  private readonly floors: readonly number[];
  private readonly own = new Matrix4();
  private readonly tints: BufferAttribute;
  private time = 1;
  private takes = 1;

  constructor(
    raw: Raw,
    { pieces, bed, floors }: Broken,
    whole: BufferGeometry,
    into: Matrix4,
    private readonly by: BodyWork,
    private readonly levels: readonly number[],
    private readonly deep: number,
  ) {
    this.pieces = pieces;
    this.bed = bed;
    this.floors = floors;
    this.start = Float32Array.from(raw.at);
    this.now = this.start.slice();
    this.was = this.start.slice();
    this.will = this.start.slice();
    this.paint = Float32Array.from(raw.tint);
    this.painted = this.paint.slice();
    this.own.copy(into).invert();
    const { geometry } = this;
    const list = (each: number, of = raw.at.length / 3) =>
      new BufferAttribute(new Float32Array(of * each), each).setUsage(DynamicDrawUsage);
    geometry.setAttribute('position', list(3));
    geometry.setAttribute('normal', list(3));
    this.tints = list(4);
    geometry.setAttribute('color', this.tints);
    geometry.setIndex(new Uint32BufferAttribute(raw.faces, 1));
    geometry.boundingSphere = whole.boundingSphere?.clone() ?? null;
    this.write();
  }

  /** The beat with this number lands. */
  strike(n: number): void {
    const { was, now, will, by } = this;
    // Whatever was still on its way is there at once.
    if (this.time < this.takes) now.set(will);
    was.set(now);
    will.set(now);
    if (by === 'scoop') this.scooped(n);
    else if (by === 'smash') this.smashed(n);
    else this.stomped(n);
    this.time = 0;
    this.takes = GIVES[by][n] ?? 0.1;
  }

  /** Two hollows that run into one, with a furrow for every finger. Then the sides run in. */
  private scooped(n: number): void {
    const { start, will, paint, deep } = this;
    const down = min(BOWL.deep, 0.72 * deep) * (n ? 0.8 : 1);
    const damp = shade(0x9a7041);
    for (let i = 0; i < start.length; i += 3) {
      const [x, y, z] = [start[i] ?? 0, start[i + 1] ?? 0, start[i + 2] ?? 0];
      const rough = lumps(x * 17, 3, z * 17);
      const r = hypot(x / BOWL.wide, z / BOWL.long) * (1 + 0.16 * rough) * (n ? 0.94 : 1);
      if (r > 1.7 || y < -0.12) continue;
      const bowl = r < 1 ? (1 - r * r) ** 0.85 : 0;
      const flank = smooth(abs(x), 0.02, 0.07) * smooth(r, 1.02, 0.6);
      const furrow = cos((TAU * (z + 0.07 * abs(x))) / FINGER) * 0.0052 * flank * (n ? 0.62 : 1);
      // It is pushed out to the sides, and most of all away from them.
      const rim = smooth(r, 0.86, 1.08) * (1 - smooth(r, 1.1, 1.62));
      const heap = 0.021 * rim * (1 + 1.4 * rough - 1.1 * clamp(z / BOWL.long, -0.6, 0.8));
      // Little runs come down where it was steep.
      const runs = n
        ? 0.011 *
          smooth(r, 0.95, 0.72) *
          smooth(r, 0.3, 0.6) *
          smooth(lumps(x * 34, 8, z * 34), 0.02, 0.2)
        : 0;
      // What was rippled there has run together.
      const level = y * (1 - 0.8 * smooth(r, 1.05, 0.7));
      will[i + 1] = level - down * bowl - furrow + heap + runs;
      const wet = 0.62 * smooth(bowl, 0.12, 0.6) * (n ? 0.8 : 1);
      const c = (i / 3) * 4;
      for (let k = 0; k < 3; k++) paint[c + k] = lerp(this.painted[c + k] ?? 0, damp[k] ?? 0, wet);
    }
  }

  /** The crust comes to pieces round the fist, and what is under it is beaten to powder. */
  private smashed(n: number): void {
    const { will, now, pieces, levels, paint } = this;
    const beat = GROUNDWORK.smash.beats[n];
    if (!beat) return;
    const { hard } = beat;
    const [ox, oz] = beat.on;
    const level = levels[n] ?? 0;
    const roll = dice(n * 17 + 5);
    this.throwOut(n, roll);
    for (const piece of pieces) {
      if (piece.thrown && piece.thrown.beat >= n) continue;
      const mid = this.middle(piece);
      const [dx, dz] = [mid[0] - ox, mid[2] - oz];
      const far = hypot(dx, dz);
      const push = hard * (1 - smooth(far, 0.03, piece.from >= 0 ? 0.23 : 0.3));
      if (push < 0.02) continue;
      const own = piece.from === n ? 1 : 0.45;
      const [rx, rz] = far > 1e-3 ? [dx / far, dz / far] : [1, 0];
      // The near edge goes down, and no two of them lie the same way.
      const over = (piece.solid ? 0.8 : own) * min(1, 1.3 * push) * roll(-0.25, 0.8);
      const spin = own * push * roll(-0.5, 0.5);
      const apart = own * push * roll(0.006, 0.05);
      // Whatever stood up out of the crust is beaten down on what lies under it.
      const high = max(0, mid[1] - (this.floors[n] ?? 0) - 0.006);
      const sinks =
        0.008 * push +
        min(1, 1.7 * push) *
          (piece.thrown ? 0.1 : piece.solid ? 0.9 : own < 1 ? 0.3 : roll(0.1, 0.62)) *
          high;
      this.moveAs(
        piece,
        mid,
        [rz, 0, -rx],
        -over,
        spin, // A crystal is knocked to bits, and only its stump is left.
        piece.solid && !piece.thrown ? 1 - 0.72 * min(1, 1.6 * push) : 1 - 0.14 * own * push,
        [rx * apart, -sinks, rz * apart],
      );
    }
    const [powder, damp] = [shade(0xffffff, 0.02), shade(0x7a7060, 0.02)];
    const { bed } = this;
    for (let i = 0; i < will.length; i += 3) {
      const [x, y, z] = [now[i] ?? 0, now[i + 1] ?? 0, now[i + 2] ?? 0];
      const far = hypot(x - ox, z - oz) * (1 + 0.5 * lumps(x * 30, 4, z * 30));
      if (far > 0.16 || y < level - 0.1) continue;
      will[i + 1] = (will[i + 1] ?? 0) - CRATER * hard * exp(-((far / 0.055) ** 2));
      const white = 0.85 * hard * exp(-((far / 0.075) ** 2));
      const c = (i / 3) * 4;
      // Under the white crust it is grey and never dries.
      const bare = bed[i / 3] ? min(0.95, 1.2 * hard) * (1 - smooth(far, 0.08, 0.16)) : 0;
      for (let k = 0; k < 4; k++) {
        const own = lerp(paint[c + k] ?? 0, damp[k] ?? 0, bare);
        paint[c + k] = lerp(own, powder[k] ?? 0, bare ? 0.35 * white : white);
      }
    }
  }

  /** The print of a boot, with what it squeezed out along its edge. */
  private stomped(n: number): void {
    const { will, pieces, levels, paint } = this;
    const beat = GROUNDWORK.stomp.beats[n];
    if (!beat) return;
    const { hard, on, side } = beat;
    const level = levels[n] ?? 0;
    const down = min(PRINT, 0.55 * this.deep) * (0.75 + 0.35 * hard);
    const roll = dice(n * 23 + 7);
    // The dry plates round it break loose, and tip in over the hole.
    for (const piece of pieces) {
      if (piece.thrown) continue;
      const mid = this.middle(piece);
      const [far] = printed(on, side, mid[0], mid[2]);
      const push = hard * smooth(far, 0.16, 0.02) * smooth(far, -0.02, 0.01);
      if (push < 0.03) continue;
      const [dx, dz] = [mid[0] - on[0], mid[2] - on[1]];
      const long = hypot(dx, dz) || 1;
      this.moveAs(
        piece,
        mid,
        [dz / long, 0, -dx / long],
        push * roll(0.06, 0.24),
        push * roll(-0.14, 0.14),
        1 - 0.03 * push,
        [(dx / long) * 0.012 * push, 0.007 * push, (dz / long) * 0.012 * push],
      );
    }
    this.throwOut(n, roll);
    const wet = shade(0x5a2215, 0.06);
    const thrown = new Set(pieces.filter((one) => one.thrown).flatMap(({ points }) => points));
    for (let i = 0; i < will.length; i += 3) {
      if (thrown.has(i / 3)) continue;
      const [x, y, z] = [will[i] ?? 0, will[i + 1] ?? 0, will[i + 2] ?? 0];
      if (y < level - 0.11 || hypot(x - on[0], z - on[1]) > 0.3) continue;
      const [raw, along] = printed(on, side, x, z);
      const far = raw + 0.006 * lumps(x * 40, 2, z * 40);
      if (far > 0.05) continue;
      const pressed = smooth(far, 0.004, -0.009);
      if (pressed > 0) {
        // Bars across it, and none in the waist of the sole.
        const bars = 0.0055 * smooth(sin((TAU * along) / BARS), -0.35, 0.35);
        const waist = smooth(abs(along - 0.022), 0.022, 0.034);
        const bottom =
          level -
          down +
          bars * waist * smooth(far, -0.006, -0.014) +
          0.004 * lumps(x * 26, 5, z * 26);
        // What lay on top stays on top, only thinner, and the gaps are squeezed shut.
        will[i + 1] = lerp(y, bottom - 0.16 * (level - y), pressed);
      } else
        will[i + 1] =
          y +
          (n > 1 ? 0.008 : 0.016) *
            hard *
            smooth(far, 0, 0.012) *
            (1 - smooth(far, 0.014, 0.045)) *
            (1 + 1.7 * lumps(x * 24, 9, z * 24));
      const dark = 0.8 * smooth(far, 0.012, -0.012) + 0.3 * (1 - smooth(far, 0.006, 0.03));
      const c = (i / 3) * 4;
      for (let k = 0; k < 4; k++)
        paint[c + k] = lerp(paint[c + k] ?? 0, wet[k] ?? 0, min(0.86, dark));
    }
  }

  private middle({ points }: Piece): readonly [number, number, number] {
    const { now } = this;
    let [x, y, z] = [0, 0, 0];
    for (const p of points) {
      x += now[p * 3] ?? 0;
      y += now[p * 3 + 1] ?? 0;
      z += now[p * 3 + 2] ?? 0;
    }
    const many = max(1, points.length);
    return [x / many, y / many, z / many];
  }

  private readonly tip = new Matrix4();
  private readonly spin = new Matrix4();
  private readonly spot = new Vector3();
  /** Tip a piece over about its middle, turn it round, and shift it. */
  private moveAs(
    { points }: Piece,
    [x, y, z]: readonly [number, number, number],
    about: readonly [number, number, number],
    over: number,
    spin: number,
    size: number,
    [sx, sy, sz]: readonly [number, number, number],
  ): void {
    const { now, will, spot } = this;
    this.tip.makeRotationAxis(spot.fromArray(about), over).multiply(this.spin.makeRotationY(spin));
    for (const p of points) {
      const i = p * 3;
      spot.set((now[i] ?? 0) - x, (now[i + 1] ?? 0) - y, (now[i + 2] ?? 0) - z);
      spot.applyMatrix4(this.tip).multiplyScalar(size);
      will[i] = x + sx + spot.x;
      will[i + 1] = y + sy + spot.y;
      will[i + 2] = z + sz + spot.z;
    }
  }

  /** What comes loose with this blow, out of the hole and down beside it. */
  private throwOut(n: number, roll: (from?: number, to?: number) => number): void {
    const { now, was, will } = this;
    for (const { thrown, points, x, y, z } of this.pieces) {
      if (thrown?.beat !== n) continue;
      const [tx, ty, tz] = thrown.to;
      const turn = this.spin.makeRotationY(roll(0, TAU));
      for (const p of points) {
        const i = p * 3;
        const { spot } = this;
        // It is folded up a thousand times smaller than it is.
        spot.set((now[i] ?? 0) - x, (now[i + 1] ?? 0) - y, (now[i + 2] ?? 0) - z);
        spot.multiplyScalar(1 / FOLDED).applyMatrix4(turn);
        was[i] = x + 0.3 * spot.x;
        was[i + 1] = y + 0.05 + 0.3 * spot.y;
        was[i + 2] = z + 0.3 * spot.z;
        will[i] = tx + spot.x;
        will[i + 1] = ty + spot.y;
        will[i + 2] = tz + spot.z;
      }
    }
  }

  /** True while it still gives way. */
  update(dt: number): boolean {
    if (this.time >= this.takes) return false;
    this.time += dt;
    const { was, now, will, by } = this;
    const t = clamp(this.time / this.takes);
    const share = by === 'scoop' ? t * t * (3 - 2 * t) : 1 - (1 - t) ** 2;
    for (let i = 0; i < now.length; i++) now[i] = lerp(was[i] ?? 0, will[i] ?? 0, share);
    this.write(share);
    return true;
  }

  /** Put it all on the card, in the frame of the shape that it is drawn as. */
  private write(share = 1): void {
    const { geometry, own, now, tints, paint } = this;
    const { position } = geometry.attributes;
    if (!position) return;
    const { array } = position;
    const m = own.elements;
    for (let i = 0; i < now.length; i += 3) {
      const [x, y, z] = [now[i] ?? 0, now[i + 1] ?? 0, now[i + 2] ?? 0];
      for (let k = 0; k < 3; k++)
        array[i + k] =
          (m[k] ?? 0) * x + (m[k + 4] ?? 0) * y + (m[k + 8] ?? 0) * z + (m[k + 12] ?? 0);
    }
    const shown = tints.array;
    // Colour comes on with the hole, from whatever it was a frame ago.
    for (let i = 0; i < shown.length; i++)
      shown[i] = share >= 1 ? (paint[i] ?? 0) : lerp(shown[i] ?? 0, paint[i] ?? 0, 0.4);
    geometry.computeVertexNormals();
    position.needsUpdate = tints.needsUpdate = true;
  }

  /** How high its top is there now, in the frame of the site. */
  height(x: number, z: number): number | null {
    return topOf({ at: this.now, faces: this.geometry.index?.array ?? [] }, x, z);
  }

  dispose(): void {
    this.geometry.dispose();
  }
}

/** How small what has not come out yet is folded. */
const FOLDED = 1e-3;

/** A small broken lump with hard edges, folded up at `at`. */
function crumb(
  { at: points, tint, faces }: Raw,
  at: readonly [number, number, number],
  size: number,
  roll: (from?: number, to?: number) => number,
  paint: () => Shade,
): void {
  // A block with every corner knocked about, so that no two are alike.
  const corners = Array.from({ length: 8 }, (_, i) =>
    [i & 1, i & 2, i & 4].map(
      (on, k) => (on ? 1 : -1) * size * roll(0.35, 1) * (k === 1 ? 0.75 : 1),
    ),
  );
  const tone = paint();
  for (const side of [
    [0, 2, 3, 1],
    [4, 5, 7, 6],
    [0, 1, 5, 4],
    [2, 6, 7, 3],
    [0, 4, 6, 2],
    [1, 3, 7, 5],
  ]) {
    const first = points.length / 3;
    for (const corner of side) {
      const [x = 0, y = 0, z = 0] = corners[corner] ?? [];
      points.push(at[0] + FOLDED * x, at[1] + FOLDED * y, at[2] + FOLDED * z);
      tint.push(...tone);
    }
    faces.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
}
