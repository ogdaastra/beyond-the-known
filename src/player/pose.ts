import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Vec3 } from '../contracts';
import { clamp } from './springs';

/**
 * Everything about one hand in one row of numbers, so that poses can be mixed: where the palm is
 * (3), how it is turned (4), how far each finger is closed (4), the thumb, how far the fingers are
 * apart, how far the elbow is lifted out from the body, how much of all this is about the thing in
 * front of them and moves with it, and how straight the wrist is kept. In the space of the camera, in metres, and always written for
 * the left. The right is its mirror.
 */
export type Pose = Float64Array;
export const POSE = 16;
export const [TURN, CURL, THUMB, SPREAD, ELBOW, REACH, STRAIGHT] = [3, 7, 11, 12, 13, 14, 15];

/** 0 is straight and 1 is a fist, index finger first. */
export type Curl = readonly [index: number, middle: number, ring: number, little: number];
export const curls = {
  flat: [0.05, 0.04, 0.05, 0.08],
  /** Closed up against the water. */
  paddle: [0.1, 0.09, 0.11, 0.15],
  rest: [0.24, 0.32, 0.38, 0.44],
  loose: [0.4, 0.48, 0.55, 0.62],
  grasp: [0.68, 0.74, 0.78, 0.82],
  fist: [0.99, 1, 1, 1],
  point: [0.03, 0.88, 0.96, 1],
} as const satisfies Record<string, Curl>;

interface Rest {
  readonly thumb?: number;
  readonly spread?: number;
  readonly elbow?: number;
  readonly reach?: number;
  readonly straight?: number;
}

const basis = new Matrix4();
const turned = new Quaternion();
const [ex, ey, ez] = [new Vector3(), new Vector3(), new Vector3()];

/** `fingers` is the way they point, and `palm` the way that the palm faces. */
export function pose(
  at: Vec3,
  fingers: Vec3,
  palm: Vec3,
  curl: Curl = curls.rest,
  { thumb = 0.2, spread = 0, elbow = 0, reach = 0, straight = 0 }: Rest = {},
): Pose {
  ez.fromArray(fingers).negate().normalize();
  ex.fromArray(palm);
  ex.addScaledVector(ez, -ex.dot(ez)).normalize();
  ey.crossVectors(ez, ex);
  turned.setFromRotationMatrix(basis.makeBasis(ex, ey, ez));
  const { x, y, z, w } = turned;
  return Float64Array.of(...at, x, y, z, w, ...curl, thumb, spread, elbow, reach, straight);
}

export const blank = (): Pose => {
  const one = new Float64Array(POSE);
  one[TURN + 3] = 1;
  return one;
};

/** 1 or -1, whichever makes the two turns the short way round from each other. */
function sign(a: Pose, b: Pose): number {
  let dot = 0;
  for (let i = TURN; i < CURL; i++) dot += (a[i] ?? 0) * (b[i] ?? 0);
  return dot < 0 ? -1 : 1;
}
/**
 * A hand at ease: the thumb up and in, halfway between the palm turned all the way up and all the
 * way out. No wrist gets half a turn away from here, so whatever is mixed by way of it never takes
 * a turn that an arm could not, and never changes its mind about the way round.
 */
export const atEase = pose([0, 0, 0], [0, 0.15, -1], [0.7, -0.7, 0]);
function straighten(out: Pose): void {
  let long = 0;
  for (let i = TURN; i < CURL; i++) long += (out[i] ?? 0) ** 2;
  long = Math.sqrt(long) || 1;
  for (let i = TURN; i < CURL; i++) out[i] = (out[i] ?? 0) / long;
}

/** Bring one pose `share` of the way to another. */
export function lay(out: Pose, over: Pose, share: number): void {
  if (share <= 0) return;
  const [from, s] = [sign(atEase, out), sign(atEase, over)];
  for (let i = 0; i < POSE; i++) {
    const turn = i >= TURN && i < CURL;
    const [a, b] = [(out[i] ?? 0) * (turn ? from : 1), (over[i] ?? 0) * (turn ? s : 1)];
    out[i] = a + (b - a) * share;
  }
  straighten(out);
}

/** Several poses at once, each with a weight. The weights come to 1. */
export class Mixed {
  private readonly sum = new Float64Array(POSE);
  private total = 0;
  clear(): this {
    this.sum.fill(0);
    this.total = 0;
    return this;
  }
  add(one: Pose, weight: number): this {
    if (weight <= 0) return this;
    const s = sign(atEase, one);
    for (let i = 0; i < POSE; i++)
      this.sum[i] = (this.sum[i] ?? 0) + weight * (one[i] ?? 0) * (i >= TURN && i < CURL ? s : 1);
    this.total += weight;
    return this;
  }
  /** Returns how much there was to mix. */
  into(out: Pose): number {
    const { sum, total } = this;
    if (total < 1e-6) return 0;
    for (let i = 0; i < POSE; i++) out[i] = (sum[i] ?? 0) / total;
    straighten(out);
    return total;
  }
}

/** One moment of a movement. With no pose the hand is where it would be without the movement. */
export interface Key {
  readonly time: number;
  readonly pose: Pose | null;
  /** Arrives fast and stops dead, as a hand does against something solid. */
  readonly hit?: boolean;
  /** Comes to rest here. */
  readonly rest?: boolean;
}

/**
 * Hands go through the poses of a movement without stopping at any of them, unless one says so.
 * That is what makes it one movement.
 */
function between(
  out: Pose,
  t: number,
  a: Pose,
  b: Pose,
  long: number,
  before: { readonly pose: Pose; readonly long: number } | null,
  after: { readonly pose: Pose; readonly long: number } | null,
  hit: boolean,
): void {
  const t2 = t * t;
  const t3 = t2 * t;
  const [h0, h1, h2, h3] = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, 3 * t2 - 2 * t3, t3 - t2];
  const sb = sign(a, b);
  const sp = before ? sign(a, before.pose) : 1;
  const sn = after ? sb * sign(b, after.pose) : 1;
  for (let i = 0; i < POSE; i++) {
    const turn = i >= TURN && i < CURL;
    const p1 = a[i] ?? 0;
    const p2 = (b[i] ?? 0) * (turn ? sb : 1);
    const m1 = before
      ? ((p2 - (before.pose[i] ?? 0) * (turn ? sp : 1)) / (long + before.long)) * long
      : 0;
    const m2 = hit
      ? (p2 - p1) * 1.9
      : after
        ? (((after.pose[i] ?? 0) * (turn ? sn : 1) - p1) / (long + after.long)) * long
        : 0;
    out[i] = h0 * p1 + h1 * m1 + h2 * p2 + h3 * m2;
  }
  straighten(out);
}

/** A movement from start to finish. */
export interface Track {
  readonly keys: readonly Key[];
}
export const lengthOf = ({ keys }: Track): number => keys.at(-1)?.time ?? 0;

/** Work out one moment of a movement on top of `base`, where the hand would be without it. */
export function readTrack({ keys }: Track, time: number, base: Pose, out: Pose): void {
  let next = keys.findIndex((key) => key.time > time);
  if (next < 0) next = keys.length - 1;
  const b = keys[Math.max(1, next)];
  const a = keys[Math.max(1, next) - 1];
  if (!a || !b) {
    out.set(base);
    return;
  }
  const long = Math.max(1e-3, b.time - a.time);
  const p = keys[Math.max(1, next) - 2];
  const n = keys[Math.max(1, next) + 1];
  between(
    out,
    clamp((time - a.time) / long, 0, 1),
    a.pose ?? base,
    b.pose ?? base,
    long,
    p && !a.hit && !a.rest ? { pose: p.pose ?? base, long: a.time - p.time } : null,
    n && !b.rest ? { pose: n.pose ?? base, long: n.time - b.time } : null,
    !!b.hit,
  );
}

/** A movement that goes round and round. Its keys lie between 0 and 1. */
export type Cycle = readonly (readonly [at: number, pose: Pose, hit?: 'hit'])[];

export function readCycle(cycle: Cycle, turn: number, out: Pose): void {
  const at = ((turn % 1) + 1) % 1;
  const many = cycle.length;
  let i = cycle.findIndex(([when]) => when > at) - 1;
  if (i < 0) i = (cycle[0]?.[0] ?? 0) > at ? -1 : many - 1;
  const key = (n: number) => {
    const lap = Math.floor(n / many);
    const [when, one, hit] = cycle[n - lap * many] ?? [0, out];
    return { when: when + lap, one, hit: !!hit };
  };
  const [p, a, b, n] = [key(i - 1), key(i), key(i + 1), key(i + 2)];
  const long = b.when - a.when;
  between(
    out,
    (at - a.when) / long,
    a.one,
    b.one,
    long,
    a.hit ? null : { pose: p.one, long: a.when - p.when },
    { pose: n.one, long: n.when - b.when },
    b.hit,
  );
}

const rounded = new Quaternion();
const small = new Quaternion();
/** Turn a whole pose about a point, and move it. `turn` is written for the left like the rest. */
export function carry(out: Pose, turn: Quaternion, about: Vector3): void {
  ex.set((out[0] ?? 0) - about.x, (out[1] ?? 0) - about.y, (out[2] ?? 0) - about.z);
  ex.applyQuaternion(turn).add(about);
  out[0] = ex.x;
  out[1] = ex.y;
  out[2] = ex.z;
  rounded.fromArray(out, TURN).premultiply(turn).toArray(out, TURN);
}

/** Nudge where a hand is, and turn it a little about its own axes. */
export function nudge(out: Pose, x: number, y: number, z: number): void {
  out[0] = (out[0] ?? 0) + x;
  out[1] = (out[1] ?? 0) + y;
  out[2] = (out[2] ?? 0) + z;
}
/** Where the thing in front of them would be, if it were straight ahead at arm's length. */
export const AHEAD = new Vector3(0, 0, -0.56);
/** Bring a pose to where that thing is, as far as the pose is about it. */
export function reachTo(out: Pose, thing: Vector3, side: -1 | 1): void {
  const reach = out[REACH] ?? 0;
  // Poses are written for the left, and the right hand has its thing in the mirror.
  const x = (thing.x - AHEAD.x) * -side;
  nudge(out, x * reach, (thing.y - AHEAD.y) * reach, (thing.z - AHEAD.z) * reach);
}
/** The same pose seen from somewhere else. A right hand is on the other side of the mirror. */
export function shift(out: Pose, way: Matrix4, turn: Quaternion, side: -1 | 1): void {
  ex.set((out[0] ?? 0) * -side, out[1] ?? 0, out[2] ?? 0).applyMatrix4(way);
  out[0] = ex.x * -side;
  out[1] = ex.y;
  out[2] = ex.z;
  rounded.fromArray(out, TURN);
  if (side > 0) rounded.set(rounded.x, -rounded.y, -rounded.z, rounded.w);
  rounded.premultiply(turn);
  if (side > 0) rounded.set(rounded.x, -rounded.y, -rounded.z, rounded.w);
  rounded.toArray(out, TURN);
}

/** The middle of a closed left fist, from the middle of the palm. */
export const FIST: Vec3 = [0.031, 0.002, -0.028];
/**
 * How the skin of the hand lies against a rail that is 17 mm thick from its middle, and against one
 * of 21.5 mm: where the rail is from the middle of the palm, and how far each finger closes.
 */
const wraps = [
  [0.032, 0.002, -0.036, 0.73, 0.79, 0.74, 0.57],
  [0.036, 0.002, -0.04, 0.63, 0.69, 0.63, 0.46],
] as const;
/**
 * A hand closed round a rail. `rail` is where the middle of it is: +Y runs along it, and the
 * fingers go round by way of -Z. `thick` is from its middle to its skin.
 */
export function gripped(rail: Matrix4, side: -1 | 1, out: Pose, thick = 0.0205): void {
  const more = (thick - 0.017) / 0.0045;
  const wrap = (i: number) => (wraps[0][i] ?? 0) * (1 - more) + (wraps[1][i] ?? 0) * more;
  rail.decompose(ex, rounded, ey);
  if (side > 0) {
    ex.x *= -1;
    rounded.set(rounded.x, -rounded.y, -rounded.z, rounded.w);
  }
  ex.sub(ez.set(wrap(0), wrap(1), wrap(2)).applyQuaternion(rounded));
  ex.toArray(out);
  rounded.toArray(out, TURN);
  for (let f = 0; f < 4; f++) out[CURL + f] = wrap(3 + f);
  out[THUMB] = 1.1;
  out[SPREAD] = out[REACH] = out[STRAIGHT] = 0;
  out[ELBOW] = 0.45;
}
/** An open hand that lies on something, with the middle of the palm at `there` and facing down. */
export function laid(there: Matrix4, side: -1 | 1, out: Pose): void {
  there.decompose(ex, rounded, ey);
  rounded.multiply(small.setFromAxisAngle(ez.set(0, 0, 1), (side * Math.PI) / 2));
  if (side > 0) {
    ex.x *= -1;
    rounded.set(rounded.x, -rounded.y, -rounded.z, rounded.w);
  }
  ex.toArray(out);
  rounded.toArray(out, TURN);
  for (let f = 0; f < 4; f++) out[CURL + f] = 0.2 + 0.03 * f;
  out[THUMB] = 0.3;
  out[SPREAD] = 0.08;
  out[REACH] = out[STRAIGHT] = 0;
  out[ELBOW] = 0.5;
}
/** The other way round: from the palm of a hand to the middle of the rail that it would close on. */
export function railIn(palm: Matrix4, side: -1 | 1): Matrix4 {
  palm.decompose(ex, rounded, ey);
  const [x, y, z] = wraps[0];
  ex.add(ez.set(-side * x, y, z).applyQuaternion(rounded));
  return palm.compose(ex, rounded, ey.set(1, 1, 1));
}
export function roll(out: Pose, x: number, y: number, z: number): void {
  small.set(x / 2, y / 2, z / 2, 1).normalize();
  rounded.fromArray(out, TURN).multiply(small).toArray(out, TURN);
}

/** One row of numbers read as what an arm wants to know, for the side that it is on. */
export function unpack(
  from: Pose,
  side: -1 | 1,
  to: {
    readonly at: Vector3;
    readonly turn: Quaternion;
    readonly curl: Float64Array;
    thumb: number;
    spread: number;
    elbow: number;
    straight: number;
  },
): void {
  to.at.fromArray(from);
  to.turn.fromArray(from, TURN);
  if (side > 0) {
    to.at.x *= -1;
    to.turn.y *= -1;
    to.turn.z *= -1;
  }
  for (let i = 0; i < 4; i++) to.curl[i] = from[CURL + i] ?? 0;
  to.thumb = from[THUMB] ?? 0;
  to.spread = from[SPREAD] ?? 0;
  to.elbow = from[ELBOW] ?? 0;
  to.straight = from[STRAIGHT] ?? 0;
}
