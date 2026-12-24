import type { Vec3 } from '../contracts';

type Triple = [number, number, number];
type Round = readonly [x: number, z: number, r: number];
type Pipe = readonly (readonly [x: number, y: number, z: number, r: number])[];

/** Where the water of a deep place moves, and what it moves for. All of it in metres and seconds. */
export interface DeepWaterPlan {
  /** A hole that the sea is drawn down through, in time with something. */
  readonly mouth: {
    readonly x: number;
    readonly z: number;
    readonly lip: number;
    readonly throat: number;
  };
  /** Level of the ground round it, and of the top of what has fallen through. */
  readonly lipY: number;
  readonly coneY: number;
  /** How hard it draws, from 0 to 1. */
  draught(seconds: number): number;
  /** Ways that warm water climbs, from the bottom up. */
  readonly lifts: readonly Pipe[];
  readonly sandfalls: readonly { readonly at: Vec3; readonly r: number }[];
  readonly chimneys: readonly (readonly [x: number, z: number, r: number, high: number])[];
  readonly eruptions: readonly { readonly chimney: number }[];
  /** -1 to 0 while one works up to it, 0 to 1 while it boils over, and null in between. */
  boiling(n: number, seconds: number): number | null;
  /** The highest that what they throw can go. */
  readonly roofY: number;
  readonly brineY: number;
  readonly lakes: readonly Round[];
  /** Degrees by which the water of this depth differs from what it would be anywhere else. */
  ambient(y: number): number;
}

/** What the water itself does to somebody in it, over and above its weight. */
export interface Bath {
  /** Degrees warmer than other water this deep. Below zero where it is colder. */
  degrees: number;
  /** How badly it scalds. 1 is as bad as standing over a vent. */
  scald: number;
  /** How much of them is in brine, from 0 to 1. */
  brine: number;
}
/** The same, and where it comes from. */
export interface Soak extends Bath {
  /** Which fall of sand they are under. */
  sand: number | null;
  /** Which eruption has caught them. */
  jet: number | null;
  /** In water that is on its way up. */
  lifted: boolean;
}

const { abs, hypot, max, min } = Math;
const clamp = (v: number) => max(0, min(1, v));
/** Metres over the lip at which the draught begins, and across the ground round it. */
const OVER = 16;
const ROUND = 20;
const DRAWN = 5.2;
const LIFT = 4.4;
/** A jet is at its full height by this much of the time that it lasts. */
const REACH = 0.16;
const PLUME = 13;

/** How strong a jet is at one moment of the time that it lasts. */
export const spout = (t: number): number =>
  t < 0 || t > 1 ? 0 : clamp(t / REACH) * clamp((1 - t) / 0.24);

/** Rules only: which way the water goes at a point, and what it does to whoever is there. */
export class DeepCurrents {
  /** The mouths of the chimneys. Found on the ground once that has loaded, or guessed until then. */
  readonly tops: number[];

  constructor(readonly plan: DeepWaterPlan) {
    this.tops = plan.chimneys.map(() => -Infinity);
  }

  /** Nearest point of the ways up: how far off their middle it is, which way they go there. */
  private readonly along: Triple = [0, 0, 0];
  private liftAt([x, y, z]: Vec3): number {
    let best = 0;
    for (const pipe of this.plan.lifts)
      for (let i = 0; i + 1 < pipe.length; i++) {
        const [a, b] = [pipe[i], pipe[i + 1]];
        if (!a || !b) continue;
        const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const span = dx * dx + dy * dy + dz * dz;
        const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / span);
        const [px, py, pz] = [a[0] + dx * t, a[1] + dy * t, a[2] + dz * t];
        const off = hypot(x - px, y - py, z - pz) / (a[3] + (b[3] - a[3]) * t);
        const pull = 1 - 0.55 * off * off;
        if (off >= 1 || pull <= best) continue;
        best = pull;
        const length = Math.sqrt(span);
        // A little towards the middle, so that nobody is rubbed along the rock.
        const inward = 0.16 * off;
        this.along[0] = dx / length + (inward * (px - x)) / a[3];
        this.along[1] = dy / length;
        this.along[2] = dz / length + (inward * (pz - z)) / a[3];
      }
    return best;
  }

  /** How hard the hole draws on this point, 0 to 1, before its rests are taken into account. */
  private drawnAt([x, y, z]: Vec3): number {
    const { mouth, lipY, coneY } = this.plan;
    if (y > lipY + OVER || y < coneY) return 0;
    const r = hypot(x - mouth.x, z - mouth.z);
    if (r > mouth.lip + ROUND) return 0;
    if (y > lipY) return clamp(1 - (y - lipY) / OVER) * clamp(1.6 - r / (mouth.lip * 0.8));
    const depth = lipY - y;
    const wide = max(mouth.throat + 1, mouth.lip - depth * 0.45);
    const ends = clamp((y - coneY) / 26);
    return r > wide ? 0 : ends * (1 - 0.7 * (r / wide) ** 2);
  }

  /** Writes the flow at this point into `out`, in metres a second. False where there is none. */
  flow(at: Vec3, seconds: number, out: Triple): boolean {
    const { plan, tops } = this;
    const [x, y, z] = at;
    out[0] = out[1] = out[2] = 0;
    const pull = this.drawnAt(at) * plan.draught(seconds);
    if (pull > 0) {
      const { mouth, lipY } = plan;
      const [dx, dz] = [mouth.x - x, mouth.z - z];
      const r = hypot(dx, dz) || 1;
      out[1] -= DRAWN * pull;
      // Over the lip it goes in from all round before it goes down.
      const inward = y > lipY - 12 ? 1.7 * pull * min(1, r / 6) : 0;
      out[0] += (dx / r) * inward;
      out[2] += (dz / r) * inward;
    }
    const lift = this.liftAt(at);
    if (lift > 0) for (const i of [0, 1, 2] as const) out[i] += this.along[i] * LIFT * lift;
    for (const { at: from, r } of plan.sandfalls) {
      const off = hypot(x - from[0], z - from[2]);
      if (off >= r || y > from[1]) continue;
      // A wide one is thin, and the draught above it does the rest.
      out[1] -= (r > 6 ? 1.4 : 3.4) * (1 - 0.6 * (off / r) ** 2);
    }
    for (const [n, [cx, cz, r]] of plan.chimneys.entries()) {
      const top = tops[n] ?? -Infinity;
      const off = hypot(x - cx, z - cz);
      const high = y - top;
      if (high < -1 || high > PLUME || off > r + 3) continue;
      out[1] += 2.2 * (1 - max(0, high) / PLUME) * clamp(1.4 - off / (r * 0.7 + high * 0.1));
    }
    for (const [n, { chimney }] of plan.eruptions.entries()) {
      const [share, off] = this.jetAt(n, chimney, at, seconds);
      if (share <= 0) continue;
      const [cx = 0, cz = 0] = plan.chimneys[chimney] ?? [];
      out[1] += 6.5 * share;
      out[0] += (((x - cx) / (off || 1)) * 2.4 + 0.2) * share;
      out[2] += ((z - cz) / (off || 1)) * 2.4 * share;
    }
    // Nobody can lie in water that is twice as heavy as they are.
    if (this.brineAt(at) > 0) out[1] += 1.6;
    return abs(out[0]) + abs(out[1]) + abs(out[2]) > 0.01;
  }

  /** How much of a jet is at this point, and how far that is from its middle. */
  private jetAt(
    n: number,
    chimney: number,
    [x, y, z]: Vec3,
    seconds: number,
  ): readonly [share: number, off: number] {
    const { plan, tops } = this;
    const [cx = 0, cz = 0, r = 1] = plan.chimneys[chimney] ?? [];
    const top = tops[chimney] ?? -Infinity;
    const off = hypot(x - cx, z - cz);
    const high = y - top;
    if (!Number.isFinite(high) || high < -2 || y > plan.roofY || off > r + 9) return [0, off];
    const t = plan.boiling(n, seconds);
    if (t === null || t < 0) return [0, off];
    const all = plan.roofY - top;
    if (high > all * clamp(t / REACH)) return [0, off];
    const wide = r * 0.75 + max(0, high) * 0.13;
    return [spout(t) * clamp((1.25 - off / wide) * 2), off];
  }

  private brineAt([x, y, z]: Vec3): number {
    const { brineY, lakes } = this.plan;
    if (y > brineY) return 0;
    return lakes.some(([lx, lz, r]) => hypot(x - lx, z - lz) < r + 6) ? clamp(brineY - y) : 0;
  }

  /** What it is like there. The answer is rewritten by the next call. */
  soak(at: Vec3, seconds: number): Readonly<Soak> {
    const { plan, tops, wet } = this;
    const [x, y, z] = at;
    wet.degrees = plan.ambient(y);
    wet.scald = 0;
    wet.sand = wet.jet = null;
    wet.brine = this.brineAt(at);
    const lift = this.liftAt(at);
    wet.lifted = lift > 0.2;
    if (lift > 0) wet.degrees = max(0, wet.degrees) + 9 * lift;
    for (const [n, { at: from, r }] of plan.sandfalls.entries())
      if (y < from[1] && hypot(x - from[0], z - from[2]) < r) wet.sand = n;
    let near = 0;
    for (const [n, [cx, cz, r, high]] of plan.chimneys.entries()) {
      const top = tops[n] ?? -Infinity;
      if (y < top - high - 6 || y > top + PLUME * 2) continue;
      const off = hypot(x - cx, z - cz) - r;
      const over = max(0, y - top);
      near = max(near, 1 - hypot(max(0, off), over * 0.6) / 13);
      // Straight over the top of it, or hard up against its side.
      if (over > 0 && over < PLUME)
        wet.scald = max(wet.scald, 1.5 * (1 - over / PLUME) * clamp(1 - off / (over * 0.12 + 1)));
      else if (!over) wet.scald = max(wet.scald, 0.8 * clamp(1 - off / 1.1));
    }
    wet.degrees += 20 * max(0, near);
    for (const [n, { chimney }] of plan.eruptions.entries()) {
      const [share] = this.jetAt(n, chimney, at, seconds);
      if (share <= 0.05) continue;
      wet.scald = max(wet.scald, 5 * share);
      wet.degrees += 40 * share;
      wet.jet = n;
    }
    return wet;
  }
  private readonly wet: Soak = {
    degrees: 0,
    scald: 0,
    brine: 0,
    sand: null,
    jet: null,
    lifted: false,
  };
}
